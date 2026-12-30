import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { BookSchema, LIMITS, ReceiptSchema, UploadLinkSchema } from './schema.js';
import { Palim, publicReceipt } from './service.js';
import { publicError, PalimError } from './errors.js';
import { publicFileUrl } from './file-url.js';
import { boundedPost } from './http.js';
import { agentGuide, connectionBrief } from './guide.js';
import type { BookScope } from './permissions.js';
import type { Env } from './types.js';
import { base64 } from './bytes.js';
import { IDEAS, askFor } from '../public/ideas.js';

const HostFileSchema = z
  .object({
    download_url: z
      .url('Give a public HTTPS address. For a file on this computer, call create_upload_link.')
      .max(8192)
      .describe('The client-provided public HTTPS download URL.'),
    file_id: z
      .string()
      .min(1)
      .max(256)
      .describe('The host file identifier; not a Palim artifact ID.'),
    mime_type: z
      .string()
      .max(160)
      .optional()
      .describe('The host-reported MIME type, when available.'),
    file_name: z.string().max(200).optional().describe('The original file name, when available.'),
  })
  .strict();
const ToolSendSchema = z
  .object({
    artifactId: z.uuid().optional(),
    file: HostFileSchema.optional(),
    resendOf: z.uuid().optional(),
    destinationId: z
      .uuid()
      .optional()
      .describe(
        'A saved destination ID confirmed to match the user’s requested recipient. Omit to use the account default.',
      ),
  })
  .strict()
  .refine(
    (v) => !!v.artifactId !== !!v.file,
    'Supply either an existing Palim artifact or one host-provided file.',
  );
/** What an agent can do about an error, beside the message a person would read. */
function nextStep(code: string, origin: string): string | undefined {
  const upload =
    'If the file is on a computer where you can run commands, call create_upload_link.';
  const settings = `Ask the user to choose or add a Kindle at ${origin}/app#studio-settings, then try again.`;
  const wait = 'Tell the user. Trying again today will not help.';
  return {
    DESTINATION_REQUIRED: settings,
    READER_NOT_FOUND: `Call list_destinations for the saved ones. ${settings}`,
    ARTIFACT_NOT_FOUND: 'Call list_artifacts. If the file has expired, upload or make it again.',
    MISSING_ASSET: 'Import the image again and use its new artifactId.',
    FILE_URL_UNSAFE: upload,
    FILE_UNAVAILABLE: upload,
    EMAIL_TOO_LARGE: 'Call get_artifact and give the user its downloadUrl.',
    BOOK_TOO_LARGE: 'Use fewer or smaller images, or make two books.',
    DAILY_LIMIT: wait,
    SEND_LIMIT: wait,
  }[code];
}
// Enough to look over a normal book without flooding the conversation.
const PICTURES = 7;
const readOnly = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};
const externalAction = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};

export function makeMcp(env: Env, owner: string, scopes: string[], clock?: () => number) {
  const server = new McpServer(
    {
      name: 'palim',
      title: 'Palim',
      version: '1.0.0',
      websiteUrl: env.ORIGIN,
      icons: [
        { src: `${env.ORIGIN}/apple-touch-icon.png`, mimeType: 'image/png', sizes: ['180x180'] },
      ],
    },
    {
      instructions: connectionBrief(env.ORIGIN),
    },
  );
  const palim = new Palim(env, clock);
  const run = async (scope: BookScope, work: () => Promise<unknown>) => {
    try {
      if (!scopes.includes(scope))
        throw new PalimError(
          'SCOPE_REQUIRED',
          `Reconnect and grant ${scope} to use this operation.`,
          403,
        );
      const value = await work();
      const result = {
        content: [
          {
            type: 'text' as const,
            text: typeof value === 'string' ? value : JSON.stringify(value),
          },
        ],
      };
      return typeof value === 'object' && value !== null && !Array.isArray(value)
        ? { ...result, structuredContent: value as Record<string, unknown> }
        : result;
    } catch (e) {
      const p = publicError(e);
      return {
        isError: true,
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              code: p.code,
              message: p.message,
              nextStep: nextStep(p.code, env.ORIGIN),
            }),
          },
        ],
      };
    }
  };
  server.registerTool(
    'get_guide',
    {
      title: 'Read the Palim agent guide',
      description:
        'Read this before writing a book: how to make one worth reading, the manuscript format with an example, and how files and sending work. Read-only; no mail or data changes.',
      inputSchema: z.object({}).strict(),
      annotations: readOnly,
    },
    async () => run('books:read', async () => agentGuide(env.ORIGIN)),
  );
  server.registerTool(
    'get_artifact',
    {
      title: 'Refresh an artifact’s private links',
      description:
        'Get fresh download and preview links for one owned, unexpired artifact. Keeps its artifact ID, bytes and content unchanged; does not render, import or send. The linksExpireAt field is separate from the artifact’s 24-hour expiresAt.',
      inputSchema: z
        .object({
          artifactId: z
            .uuid()
            .describe('The ID returned when the artifact was created or uploaded.'),
        })
        .strict(),
      annotations: readOnly,
    },
    async ({ artifactId }) => run('books:read', () => palim.artifactView(owner, artifactId)),
  );
  server.registerTool(
    'list_artifacts',
    {
      title: 'List owned artifacts for recovery',
      description:
        'List this signed-in account’s unexpired artifacts with their IDs, names, types, sizes, hashes, expiry and fresh private links. Use when a creation or import response was lost: find the exact artifact here and recover the same bytes without rendering again, importing again or sending. Read-only; never sends mail.',
      inputSchema: z.object({}).strict(),
      annotations: readOnly,
    },
    async () => run('books:read', () => palim.artifactList(owner)),
  );
  server.registerTool(
    'check_book',
    {
      title: 'Check a draft before making it',
      description:
        'Read a manuscript the way an editor would, without making a book. Read get_guide before writing one. Returns the word count, layout warnings, notes on the writing, and pictures of the cover and the drawn figures to look at. Empty notes mean the rules found nothing, not that the writing is good. Uses none of the daily book creations and never sends mail. Call it on every draft, fix what is right to fix, then call create_book.',
      inputSchema: BookSchema.describe('The same manuscript you would give create_book.'),
      annotations: { ...readOnly, idempotentHint: false },
    },
    async (input) => {
      let pictures: { type: 'image'; data: string; mimeType: string }[] = [];
      const result = await run('books:write', async () => {
        const { drawings, ...report } = await palim.check(owner, input);
        const shown = drawings.slice(0, PICTURES);
        pictures = shown.map(({ bytes }) => ({
          type: 'image',
          data: base64(bytes),
          mimeType: 'image/png',
        }));
        return { ...report, pictures: shown.map(({ id }) => id) };
      });
      return { ...result, content: [...result.content, ...pictures] };
    },
  );
  server.registerTool(
    'create_book',
    {
      title: 'Create an illustrated EPUB',
      description:
        'Create a private illustrated EPUB from the supplied manuscript, with optional minimal monochrome figures (plot, graph, trace, anatomy, equation, table, mermaid, bars, image) and native EPUB3 footnotes. Example: {"title":"A short guide","language":"en","chapters":[{"title":"Start","markdown":"A clear first page."}]}. Returns artifact ID, private links, expiry, warnings and notes on the writing. Uses one of the day’s book creations, so read get_guide and call check_book first. For existing articles or documents in full, put them in one EPUB and use create_upload_link instead. Never sends mail.',
      inputSchema: BookSchema.describe(
        'The complete manuscript and optional metadata/figures used to render a new EPUB. The supplied manuscript is authored by the agent; Palim does not infer or add content.',
      ),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (input) => run('books:write', () => palim.create(owner, input)),
  );
  server.registerTool(
    'list_destinations',
    {
      title: 'List saved Kindle destinations',
      description:
        'List this signed-in account’s saved destination labels and IDs; the stored email field is omitted. Use only when a label clearly matches the recipient requested by the user; otherwise ask the user to choose in Settings. Read-only; never sends mail.',
      inputSchema: z.object({}).strict(),
      _meta: { securitySchemes: [{ type: 'oauth2', scopes: ['books:send'] }] },
      annotations: readOnly,
    },
    async () => run('books:send', () => palim.listDestinations(owner)),
  );
  server.registerTool(
    'import_image',
    {
      title: 'Import an image for a book',
      description:
        'Import a client-provided PNG or JPEG as a private temporary figure asset. Returns an owned artifactId for create_book. Uses the shared upload allowance; never sends mail.',
      inputSchema: z.object({ file: HostFileSchema }).strict(),
      _meta: {
        'openai/fileParams': ['file'],
        securitySchemes: [{ type: 'oauth2', scopes: ['books:write'] }],
      },
      annotations: externalAction,
    },
    async ({ file }) =>
      run('books:write', () =>
        palim.importHostFile(
          owner,
          {
            download_url: file.download_url,
            filename: file.file_name || 'image',
          },
          true,
        ),
      ),
  );
  server.registerTool(
    'create_upload_link',
    {
      title: 'Upload a file from this computer',
      description:
        'Get a private link for putting one local EPUB, PDF, PNG or JPEG into this account. Use it when the file is on a computer where you can run commands; never publish a file to make it reachable. PUT the raw bytes to uploadUrl, for example with the returned curl command. The link works once and expires in 10 minutes. Then use the artifactId with send_document or as a figure’s assetId. Never sends mail.',
      inputSchema: UploadLinkSchema,
      _meta: { securitySchemes: [{ type: 'oauth2', scopes: ['books:write'] }] },
      annotations: { ...externalAction, openWorldHint: false },
    },
    async (input) => run('books:write', () => palim.uploadLink(owner, input)),
  );
  server.registerTool(
    'send_document',
    {
      title: 'Send a book unchanged',
      description:
        'Send an owned EPUB/PDF artifact or host file unchanged to a selected saved Kindle address, only when requested. For a file on this computer, call create_upload_link first and send its artifactId. Repeated intent returns its first receipt with alreadyRequested: true and sends nothing; resendOf requires an explicit additional copy. Acceptance is not Kindle import.',
      inputSchema: ToolSendSchema,
      _meta: {
        'openai/fileParams': ['file'],
        securitySchemes: [{ type: 'oauth2', scopes: ['books:send'] }],
      },
      annotations: externalAction,
    },
    async (input) =>
      run('books:send', async () => {
        if (input.artifactId)
          return palim.send(owner, input.artifactId, input.resendOf, input.destinationId);
        // Preflight before the import spends the upload allowance or fetches anything:
        // the URL must be public and the destination must resolve.
        const url = publicFileUrl(input.file!.download_url);
        await palim.verifyDestination(owner, input.destinationId);
        const imported = await palim.importHostFile(owner, {
          download_url: url,
          filename: input.file!.file_name || 'reading',
        });
        // destinationId stays as given: explicit and default intents freeze
        // different idempotency keys, so the preflight's resolved row is not threaded.
        return palim.send(owner, imported.artifactId, input.resendOf, input.destinationId);
      }),
  );
  server.registerTool(
    'get_delivery',
    {
      title: 'Read a delivery receipt',
      description:
        'Read the latest submission evidence for one owned delivery. Does not resend, access your Amazon library or claim that a book was read.',
      inputSchema: ReceiptSchema,
      annotations: readOnly,
    },
    async (input) =>
      run('books:read', async () => {
        return publicReceipt(await palim.delivery(owner, input.deliveryId));
      }),
  );
  // Requests a person can pick from their app's own menu, written as if they had typed them.
  for (const idea of IDEAS) {
    const { fill } = idea;
    server.registerPrompt(
      idea.name,
      {
        title: idea.label,
        description: askFor(idea),
        argsSchema: fill
          ? { [fill.name]: z.string().trim().min(1).max(300).describe(fill.about) }
          : {},
      },
      (given) => ({
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `${askFor(idea, fill && given[fill.name])}\n\nUse Palim. Read get_guide first and follow it.`,
            },
          },
        ],
      }),
    );
  }
  return server;
}
export async function mcpFetch(
  request: Request,
  env: Env,
  owner: string,
  scopes: string[],
): Promise<Response> {
  await new Palim(env).user(owner);
  if (request.headers.has('origin') && request.headers.get('origin') !== env.ORIGIN)
    return new Response('Origin not allowed', { status: 403 });
  // Every answer is a single JSON response, so there is no event stream to open.
  if (request.method === 'GET')
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
  const bounded = await boundedPost(request, LIMITS.manuscriptBytes);
  const server = makeMcp(env, owner, scopes),
    transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
  try {
    await server.connect(transport);
    const result = await transport.handleRequest(bounded);
    const body = await result.arrayBuffer();
    return new Response(body.byteLength ? body : null, {
      status: result.status,
      headers: result.headers,
    });
  } finally {
    await server.close();
  }
}
