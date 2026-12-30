import { IDEAS } from '../public/ideas.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { z } from 'zod';
import JSZip from 'jszip';
import { makeMcp } from '../src/mcp.js';
import { appFetch } from '../src/routes.js';
import { buildBook } from '../src/book.js';
import { sampleImage, fixture, simpleBook, pdf, NOW } from './helpers.js';

function output(value: unknown): Record<string, unknown> {
  const result = z
    .object({ content: z.array(z.object({ type: z.literal('text'), text: z.string() })) })
    .parse(value);
  const parsed = z.record(z.string(), z.unknown()).parse(JSON.parse(result.content[0]!.text));
  const call = value as { isError?: boolean; structuredContent?: Record<string, unknown> };
  if (call.isError) assert.equal(call.structuredContent, undefined);
  else assert.deepEqual(call.structuredContent, parsed);
  return parsed;
}
async function connect(
  f: Awaited<ReturnType<typeof fixture>>,
  owner = 'alice',
  scopes = ['books:read', 'books:write', 'books:send'],
) {
  const server = makeMcp(f.env, owner, scopes, f.clock),
    client = new Client({ name: 'delivery-contract-test', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  await client.connect(b);
  return {
    client,
    async close() {
      await client.close();
      await server.close();
    },
  };
}

test('MCP imports an owned image and creates an EPUB with repeated captions', async (t) => {
  const f = await fixture();
  const image = sampleImage();
  t.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(init?.redirect, 'manual');
    assert.equal(init?.credentials, 'omit');
    assert.equal(init?.referrerPolicy, 'no-referrer');
    return new Response(new Uint8Array(image).buffer);
  });
  const alice = await connect(f);
  const bob = await connect(f, 'bob');
  try {
    const imported = await alice.client.callTool({
      name: 'import_image',
      arguments: { file: { download_url: 'https://files.example/figure.png', file_id: 'host-id' } },
    });
    assert.notEqual(imported.isError, true);
    const assetId = output(imported).artifactId;
    const manuscript = {
      ...simpleBook,
      chapters: [
        { title: 'Figures', markdown: '![one](figure:example)\n\n![two](figure:example)' },
      ],
      figures: [
        {
          kind: 'image',
          id: 'example',
          assetId,
          alt: 'A synthetic illustration',
          caption: 'A useful caption',
        },
      ],
    };
    const denied = await bob.client.callTool({ name: 'create_book', arguments: manuscript });
    assert.equal(denied.isError, true);
    const result = await alice.client.callTool({ name: 'create_book', arguments: manuscript });
    assert.notEqual(result.isError, true);
    const bookId = output(result).artifactId;
    const epub = (await f.vault.get(`alice/${bookId}`))!;
    const zip = await JSZip.loadAsync(epub);
    const chapter = await zip.file('EPUB/chapter-1.xhtml')!.async('text');
    assert.equal((chapter.match(/<figure\b/g) ?? []).length, 2);
    assert.equal(
      (
        chapter.match(
          /<figcaption><span [^>]*class="figure-number">Figure 1\.<\/span> <span class="caption-text">A useful caption<\/span><\/figcaption>/g,
        ) ?? []
      ).length,
      2,
    );
    assert.equal((chapter.match(/alt="A synthetic illustration"/g) ?? []).length, 2);
    assert.deepEqual(await zip.file('EPUB/fig-example.png')!.async('nodebuffer'), image);
    assert.equal(f.sent.length, 0);
  } finally {
    await alice.close();
    await bob.close();
  }
});

test('MCP image import enforces scope, URL, image format and upload allowance', async (t) => {
  const f = await fixture();
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    return new Response('not an image');
  });
  const readonly = await connect(f, 'alice', ['books:read']);
  const writer = await connect(f);
  const hostFile = { download_url: 'https://files.example/file', file_id: 'host-id' };
  try {
    const forbidden = await readonly.client.callTool({
      name: 'import_image',
      arguments: { file: hostFile },
    });
    assert.equal(output(forbidden).code, 'SCOPE_REQUIRED');
    const unsafe = await writer.client.callTool({
      name: 'import_image',
      arguments: { file: { ...hostFile, download_url: 'http://127.0.0.1/private' } },
    });
    assert.equal(unsafe.isError, true);
    assert.equal(calls, 0);
    const invalid = await writer.client.callTool({
      name: 'import_image',
      arguments: { file: hostFile },
    });
    assert.equal(output(invalid).code, 'IMAGE_FORMAT');
    assert.equal(calls, 1);
    for (let i = 0; i < 19; i++)
      f.sql
        .prepare('INSERT INTO operations(id,owner,kind,created_at) VALUES(?,?,?,?)')
        .run(`image-admission-${i}`, 'alice', 'upload', Math.floor(Date.now() / 1000));
    const full = await writer.client.callTool({
      name: 'import_image',
      arguments: { file: hostFile },
    });
    assert.equal(full.isError, true);
    assert.equal(calls, 1);
    assert.equal(f.objects.size, 0);
    assert.equal(f.sent.length, 0);
  } finally {
    await readonly.close();
    await writer.close();
  }
});

test('MCP creation resumes after an account render increase without resetting attempts', async () => {
  const f = await fixture();
  f.sql.prepare('UPDATE users SET daily_render_limit=5 WHERE id=?').run('alice');
  for (const id of ['used-1', 'used-2', 'used-3', 'used-4', 'used-5'])
    f.sql
      .prepare('INSERT INTO operations(id,owner,kind,created_at) VALUES(?,?,?,?)')
      .run(id, 'alice', 'render', NOW);
  const c = await connect(f);
  try {
    const blocked = await c.client.callTool({ name: 'create_book', arguments: simpleBook });
    assert.equal(blocked.isError, true);
    assert.equal(output(blocked).code, 'DAILY_LIMIT');
    assert.match(String(output(blocked).message), /daily book creation limit.*after midnight UTC/);
    f.sql.prepare('UPDATE users SET daily_render_limit=20 WHERE id=?').run('alice');
    const created = await c.client.callTool({ name: 'create_book', arguments: simpleBook });
    assert.notEqual(created.isError, true);
    assert.equal(output(created).generated, true);
    assert.equal(
      f.sql
        .prepare("SELECT COUNT(*) n FROM operations WHERE owner='alice' AND kind='render'")
        .get()!.n,
      6,
    );
    assert.equal(f.sent.length, 0);
  } finally {
    await c.close();
  }
});

test('MCP send_document and get_delivery preserve bytes and never double-send a repeated intent', async () => {
  const f = await fixture(),
    original = (await buildBook(simpleBook)).bytes;
  f.setTime(Math.floor(Date.now() / 1000));
  const artifact = await f.palim.upload('alice', original, 'existing.epub');
  const c = await connect(f);
  try {
    const sent = await c.client.callTool({
      name: 'send_document',
      arguments: { artifactId: artifact.artifactId },
    });
    assert.notEqual(sent.isError, true);
    const receipt = output(sent);
    assert.equal(receipt.state, 'submitted');
    assert.equal(receipt.kindleReceipt, 'unverified');
    assert.deepEqual(Buffer.from(f.sent[0]!.attachments[0]!.content), Buffer.from(original));
    const read = await c.client.callTool({
      name: 'get_delivery',
      arguments: { deliveryId: receipt.deliveryId },
    });
    assert.notEqual(read.isError, true);
    assert.equal(output(read).deliveryId, receipt.deliveryId);
    const repeat = await c.client.callTool({
      name: 'send_document',
      arguments: { artifactId: artifact.artifactId },
    });
    assert.equal(output(repeat).deliveryId, receipt.deliveryId);
    assert.equal(f.sent.length, 1);
  } finally {
    await c.close();
  }
});

test('get_artifact refreshes expired links for the same bytes without rendering, uploading or sending', async (t) => {
  const f = await fixture();
  let now = Math.floor(Date.now() / 1000);
  t.mock.method(Date, 'now', () => now * 1000);
  f.setTime(now);
  const c = await connect(f);
  try {
    const created = await c.client.callTool({ name: 'create_book', arguments: simpleBook });
    const original = output(created);
    const artifactId = original.artifactId as string;
    const sha = original.sha256;
    const expiresAt = original.expiresAt;
    const operationsBefore = f.sql.prepare('SELECT count(*) n FROM operations').get()!.n;
    const storedBytes = (await f.vault.get(`alice/${artifactId}`))!;

    now += 901;
    f.setTime(now);
    const staleUrl = original.downloadUrl as string;
    await assert.rejects(f.palim.download(new Request(staleUrl), artifactId, 'file'), /expired/);
    const refreshed = output(
      await c.client.callTool({ name: 'get_artifact', arguments: { artifactId } }),
    );
    assert.equal(refreshed.artifactId, artifactId);
    assert.equal(refreshed.sha256, sha);
    assert.equal(refreshed.expiresAt, expiresAt);
    assert.equal(refreshed.bytes, original.bytes);
    assert.ok(
      Date.parse(refreshed.linksExpireAt as string) > Date.parse(original.linksExpireAt as string),
    );
    for (const key of ['downloadUrl', 'sourceUrl', 'previewUrl', 'coverUrl']) {
      const url = refreshed[key];
      if (typeof url === 'string')
        assert.equal(
          Number(new URL(url).searchParams.get('expires')),
          Date.parse(refreshed.linksExpireAt as string) / 1000,
        );
    }
    const downloaded = await f.palim.download(
      new Request(refreshed.downloadUrl as string),
      artifactId,
      'file',
    );
    assert.equal(downloaded.status, 200);
    assert.deepEqual(new Uint8Array(await downloaded.arrayBuffer()), storedBytes);
    now = Date.parse(expiresAt as string) / 1000 - 1;
    f.setTime(now);
    const lastLinks = output(
      await c.client.callTool({ name: 'get_artifact', arguments: { artifactId } }),
    );
    assert.equal(lastLinks.linksExpireAt, expiresAt);
    assert.equal(f.sql.prepare('SELECT count(*) n FROM operations').get()!.n, operationsBefore);
    assert.equal(f.sent.length, 0);
  } finally {
    await c.close();
  }
});

test('get_artifact enforces read scope, account ownership, active account and artifact expiry', async () => {
  const f = await fixture();
  const now = Math.floor(Date.now() / 1000);
  f.setTime(now);
  const artifact = await f.palim.create('alice', simpleBook);
  const owner = await connect(f);
  const other = await connect(f, 'bob');
  const readonly = await connect(f, 'alice', ['books:send']);
  try {
    const deniedScope = await readonly.client.callTool({
      name: 'get_artifact',
      arguments: { artifactId: artifact.artifactId },
    });
    assert.equal(deniedScope.isError, true);
    assert.equal(output(deniedScope).code, 'SCOPE_REQUIRED');

    const deniedOwner = await other.client.callTool({
      name: 'get_artifact',
      arguments: { artifactId: artifact.artifactId },
    });
    assert.equal(deniedOwner.isError, true);
    assert.equal(output(deniedOwner).code, 'ARTIFACT_NOT_FOUND');

    f.sql.prepare('UPDATE users SET disabled=1 WHERE id=?').run('alice');
    const disabled = await owner.client.callTool({
      name: 'get_artifact',
      arguments: { artifactId: artifact.artifactId },
    });
    assert.equal(disabled.isError, true);
    assert.equal(output(disabled).code, 'SIGN_IN_REQUIRED');
    f.sql.prepare('UPDATE users SET disabled=0 WHERE id=?').run('alice');

    f.sql
      .prepare('UPDATE artifacts SET expires_at=? WHERE id=? AND owner=?')
      .run(now - 1, artifact.artifactId, 'alice');
    const expired = await owner.client.callTool({
      name: 'get_artifact',
      arguments: { artifactId: artifact.artifactId },
    });
    assert.equal(expired.isError, true);
    assert.equal(output(expired).code, 'ARTIFACT_NOT_FOUND');
    assert.equal(f.sent.length, 0);
  } finally {
    await owner.close();
    await other.close();
    await readonly.close();
  }
});

test('MCP accepts a real host-file shape and forwards the fetched bytes unchanged', async (t) => {
  const f = await fixture(),
    original = (await buildBook(simpleBook)).bytes;
  let fetched = 0;
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(String(input), 'https://files.example/synthetic-book.epub');
    assert.equal(init?.redirect, 'manual');
    assert.ok(init?.signal);
    fetched++;
    return new Response(new Uint8Array(original).buffer, {
      headers: { 'Content-Type': 'application/epub+zip' },
    });
  });
  const c = await connect(f);
  try {
    const response = await c.client.callTool({
      name: 'send_document',
      arguments: {
        file: {
          download_url: 'https://files.example/synthetic-book.epub',
          file_id: 'synthetic-file-id',
          mime_type: 'application/epub+zip',
          file_name: 'Original author.epub',
        },
      },
    });
    assert.notEqual(response.isError, true);
    assert.equal(output(response).state, 'submitted');
    assert.equal(fetched, 1);
    assert.equal(f.sent.length, 1);
    assert.deepEqual(Buffer.from(f.sent[0]!.attachments[0]!.content), Buffer.from(original));
    const objects = f.sql.prepare('SELECT generated FROM artifacts').all();
    assert.equal(objects.length, 1);
    assert.equal(objects[0]?.generated, 0);
  } finally {
    await c.close();
  }
});

test('unsafe host-file URLs disclose no URL secrets and cause no network or side effects', async (t) => {
  const f = await fixture();
  t.mock.method(globalThis, 'fetch', async () => {
    assert.fail('A denied origin must never be fetched');
  });
  const c = await connect(f);
  try {
    const result = await c.client.callTool({
      name: 'send_document',
      arguments: {
        file: {
          download_url:
            'https://private-user:private-password@untrusted.example/private-book.epub?signature=private-token#private-fragment',
          file_id: 'private-file-identifier',
        },
      },
    });
    assert.equal(result.isError, true);
    const error = output(result);
    assert.equal(error.code, 'FILE_URL_UNSAFE');
    assert.equal(
      error.message,
      'Use a public HTTPS file URL on port 443 without credentials, IP literals, local names or fragments.',
    );
    assert.equal(f.sent.length, 0);
    for (const table of ['artifacts', 'deliveries', 'operations', 'mail_attempts'])
      assert.equal(f.sql.prepare(`SELECT count(*) AS n FROM ${table}`).get()!.n, 0);
  } finally {
    await c.close();
  }
});

test('MCP delivery ownership and scope failures occur before email submission', async () => {
  const f = await fixture();
  f.setTime(Math.floor(Date.now() / 1000));
  const artifact = await f.palim.upload('alice', pdf(), 'original.pdf');
  const bob = await connect(f, 'bob'),
    limited = await connect(f, 'alice', ['books:read']);
  try {
    const denied = await bob.client.callTool({
      name: 'send_document',
      arguments: { artifactId: artifact.artifactId },
    });
    assert.equal(denied.isError, true);
    assert.equal(output(denied).code, 'ARTIFACT_NOT_FOUND');
    const noScope = await limited.client.callTool({
      name: 'send_document',
      arguments: { artifactId: artifact.artifactId },
    });
    assert.equal(noScope.isError, true);
    assert.equal(output(noScope).code, 'SCOPE_REQUIRED');
    assert.equal(f.sent.length, 0);
  } finally {
    await bob.close();
    await limited.close();
  }
});

test('an agent that loses a creation response recovers the artifact through list_artifacts', async () => {
  const f = await fixture();
  const alice = await connect(f);
  // The artifact is committed, then the response carrying its ID is lost.
  const created = output(
    await alice.client.callTool({ name: 'create_book', arguments: simpleBook }),
  );
  const lostId = created.artifactId;
  const rendersBefore = (await f.palim.account('alice')).limits.renders;

  const recovered = output(await alice.client.callTool({ name: 'list_artifacts', arguments: {} }));
  const list = recovered.artifacts as Array<Record<string, unknown>>;
  const found = list.find((a) => a.artifactId === lostId);
  assert.ok(found, 'the lost artifact is discoverable');
  assert.equal(found!.sha256, created.sha256);
  assert.equal(found!.filename, created.filename);
  assert.equal(typeof found!.expiresAt, 'string');
  assert.equal(typeof found!.downloadUrl, 'string');

  // The refreshed link serves the same bytes — recovery without re-rendering.
  const download = await f.palim.download(
    new Request(found!.downloadUrl as string),
    lostId as string,
    'file',
  );
  assert.equal(download.status, 200);
  const bytes = new Uint8Array(await download.arrayBuffer());
  assert.equal(bytes.length, created.bytes);

  // Recovery is read-only: no render debit, no send, and no other account sees it.
  assert.equal((await f.palim.account('alice')).limits.renders, rendersBefore);
  const bob = await connect(f, 'bob');
  const bobList = output(await bob.client.callTool({ name: 'list_artifacts', arguments: {} }));
  assert.equal((bobList.artifacts as unknown[]).length, 0);
  await alice.close();
  await bob.close();
});

test('destination discovery is scoped, tenant-owned, email-free and read-only', async () => {
  const f = await fixture();
  f.sql.prepare('DELETE FROM reader_destinations WHERE owner=?').run('alice');
  f.sql.prepare('DELETE FROM reader_destinations WHERE owner=?').run('bob');
  f.sql
    .prepare('INSERT INTO reader_destinations(id,owner,label,email,confirmed_at) VALUES(?,?,?,?,?)')
    .run('alice-reader', 'alice', 'Home Kindle', 'alice-private@example.test', 1);
  f.sql
    .prepare('INSERT INTO reader_destinations(id,owner,label,email,confirmed_at) VALUES(?,?,?,?,?)')
    .run('bob-reader', 'bob', 'Bob Kindle', 'bob-private@example.test', 1);
  f.sql
    .prepare('UPDATE users SET default_destination_id=? WHERE id=?')
    .run('alice-reader', 'alice');
  const alice = await connect(f);
  const bobWithoutSend = await connect(f, 'bob', ['books:read']);
  try {
    const result = await alice.client.callTool({ name: 'list_destinations', arguments: {} });
    const data = output(result);
    assert.deepEqual(data.destinations, [
      { id: 'alice-reader', label: 'Home Kindle', isDefault: true },
    ]);
    assert.equal(data.defaultDestinationId, 'alice-reader');
    assert.equal(data.setupUrl, 'https://palim.example/app#studio-settings');
    f.sql
      .prepare('UPDATE users SET default_destination_id=? WHERE id=?')
      .run('bob-reader', 'alice');
    const staleDefault = output(
      await alice.client.callTool({ name: 'list_destinations', arguments: {} }),
    );
    assert.equal(staleDefault.defaultDestinationId, null);
    assert.deepEqual(staleDefault.destinations, [
      { id: 'alice-reader', label: 'Home Kindle', isDefault: false },
    ]);
    assert.doesNotMatch(JSON.stringify(staleDefault), /bob-reader|Bob Kindle|@example\.test/);
    assert.doesNotMatch(
      JSON.stringify(data),
      /@example\.test|bob-reader|Bob Kindle|sender|artifacts/i,
    );
    const denied = await bobWithoutSend.client.callTool({
      name: 'list_destinations',
      arguments: {},
    });
    assert.equal(denied.isError, true);
    assert.equal(output(denied).code, 'SCOPE_REQUIRED');
    assert.equal(f.sent.length, 0);
    assert.equal(f.sql.prepare('SELECT count(*) n FROM deliveries').get()!.n, 0);
  } finally {
    await alice.close();
    await bobWithoutSend.close();
  }
});

test('destination discovery rejects a disabled account even when called directly', async () => {
  const f = await fixture();
  f.sql.prepare('UPDATE users SET disabled=1 WHERE id=?').run('alice');
  const c = await connect(f);
  try {
    const result = await c.client.callTool({ name: 'list_destinations', arguments: {} });
    assert.equal(result.isError, true);
    assert.equal(result.structuredContent, undefined);
    assert.equal(output(result).code, 'SIGN_IN_REQUIRED');
    assert.equal(f.sent.length, 0);
  } finally {
    await c.close();
  }
});

test('MCP receipt access cannot disclose another account’s submission', async () => {
  const f = await fixture();
  f.setTime(Math.floor(Date.now() / 1000));
  const artifact = await f.palim.upload('alice', pdf(), 'original.pdf'),
    receipt = await f.palim.send('alice', artifact.artifactId);
  const bob = await connect(f, 'bob');
  try {
    const result = await bob.client.callTool({
      name: 'get_delivery',
      arguments: { deliveryId: receipt.deliveryId },
    });
    assert.equal(result.isError, true);
    assert.equal(output(result).code, 'DELIVERY_NOT_FOUND');
    assert.equal(f.sent.length, 1);
  } finally {
    await bob.close();
  }
});

test('MCP send_document validates saved destination before downloading a host file', async (t) => {
  const f = await fixture();
  f.sql.prepare('DELETE FROM reader_destinations WHERE owner=?').run('alice');
  let fetched = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    fetched++;
    return new Response(pdf(), { headers: { 'Content-Type': 'application/pdf' } });
  });
  const c = await connect(f);
  try {
    const missing = await c.client.callTool({
      name: 'send_document',
      arguments: {
        file: {
          download_url: 'https://files.example/unseen-book.pdf',
          file_id: 'host-file-1',
          file_name: 'Book.pdf',
        },
      },
    });
    assert.equal(missing.isError, true);
    assert.equal(output(missing).code, 'DESTINATION_REQUIRED');
    assert.equal(fetched, 0);
    assert.equal(f.objects.size, 0);
    assert.equal(f.sent.length, 0);
    for (const table of ['artifacts', 'deliveries', 'operations'])
      assert.equal(f.sql.prepare(`SELECT count(*) n FROM ${table}`).get()!.n, 0);
  } finally {
    await c.close();
  }
});

test('an agent uploads a local file through a one-time link and sends those exact bytes', async () => {
  const f = await fixture();
  f.setTime(Math.floor(Date.now() / 1000));
  const c = await connect(f);
  const original = (await buildBook(simpleBook)).bytes;
  const put = (url: string, body: Uint8Array) =>
    appFetch(new Request(url, { method: 'PUT', body: new Uint8Array(body).buffer }), f.env);
  try {
    const link = output(
      await c.client.callTool({
        name: 'create_upload_link',
        arguments: { filename: 'My $(articles) "2026".epub' },
      }),
    );
    const url = String(link.uploadUrl);
    assert.equal(link.command, `curl -sS -T "/path/to/the/file" "${url}"`);
    // Nothing in the address can end the quotes or run as a command.
    assert.match(url, /^https:\/\/palim\.example\/upload\/[\w./:?=&%+*-]+$/);

    const response = await put(url, original);
    assert.equal(response.status, 201);
    const uploaded = (await response.json()) as Record<string, unknown>;
    assert.equal(uploaded.artifactId, link.artifactId);
    assert.equal(f.sent.length, 0);

    await assert.rejects(put(url, original), { code: 'LINK_USED' });
    await f.palim.remove('alice', String(link.artifactId));
    await assert.rejects(put(url, original), { code: 'LINK_USED' });
    assert.equal(f.objects.size, 0);

    const again = output(
      await c.client.callTool({
        name: 'create_upload_link',
        arguments: { filename: 'articles.epub' },
      }),
    );
    await put(String(again.uploadUrl), original);
    const sent = await c.client.callTool({
      name: 'send_document',
      arguments: { artifactId: again.artifactId },
    });
    assert.equal(output(sent).state, 'submitted');
    assert.deepEqual(Buffer.from(f.sent[0]!.attachments[0]!.content), Buffer.from(original));
  } finally {
    await c.close();
  }
});

test('an upload link refuses changes, late use, foreign files, full days and missing permission', async () => {
  const f = await fixture();
  const now = Math.floor(Date.now() / 1000);
  const put = (url: string | URL, body: Uint8Array = pdf()) =>
    f.palim.receiveUpload(
      new Request(url, { method: 'PUT', body: new Uint8Array(body).buffer }),
      new URL(url).pathname.split('/')[2]!,
    );
  const link = async (kind: 'document' | 'image' = 'document') =>
    (await f.palim.uploadLink('alice', { filename: 'paper.pdf', kind })).uploadUrl;
  f.setTime(now);

  for (const [key, value] of [
    ['owner', 'bob'],
    ['kind', 'image'],
    ['filename', 'other.pdf'],
    ['expires', String(now + 599)],
    ['signature', '0'.repeat(64)],
  ] as const) {
    const changed = new URL(await link());
    changed.searchParams.set(key, value);
    await assert.rejects(put(changed), { code: 'ACCESS_DENIED' }, key);
  }
  const moved = new URL(await link());
  moved.pathname = `/upload/${crypto.randomUUID()}`;
  await assert.rejects(put(moved), { code: 'ACCESS_DENIED' });

  const late = await link();
  f.setTime(now + 600);
  await assert.rejects(put(late), { code: 'LINK_EXPIRED' });
  f.setTime(now);

  await assert.rejects(put(await link(), new TextEncoder().encode('not a book')));
  await assert.rejects(put(await link('image')), { code: 'IMAGE_FORMAT' });
  assert.equal(f.objects.size, 0);
  assert.equal((await put(await link('image'), sampleImage())).kind, 'image');

  const waiting = await link();
  for (let i = 0; i < 20; i++)
    f.sql
      .prepare('INSERT INTO operations(id,owner,kind,created_at) VALUES(?,?,?,?)')
      .run(`full-${i}`, 'alice', 'upload', now);
  await assert.rejects(put(waiting), { code: 'DAILY_LIMIT' });

  const reader = await connect(f, 'alice', ['books:read', 'books:send']);
  try {
    const denied = await reader.client.callTool({
      name: 'create_upload_link',
      arguments: { filename: 'paper.pdf' },
    });
    assert.equal(output(denied).code, 'SCOPE_REQUIRED');
  } finally {
    await reader.close();
  }
});

test('errors tell an agent what to do next, before and after a tool runs', async () => {
  const f = await fixture();
  const c = await connect(f);
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = await c.client.callTool({ name, arguments: args });
    assert.equal(result.isError, true);
    return result;
  };
  const chapters = [{ title: 'One', markdown: 'Words.' }];
  try {
    const long = 'x'.repeat(49_000);
    for (const manuscript of [
      { title: 'Many', chapters: Array(25).fill(chapters[0]) },
      { title: 'Long', chapters: Array(5).fill({ title: 'Long', markdown: long }) },
      {
        title: 'Pictures',
        chapters,
        figures: Array.from({ length: 13 }, (_, i) => ({
          kind: 'image',
          id: `f${i}`,
          assetId: crypto.randomUUID(),
          alt: 'A picture',
          caption: 'A picture',
        })),
      },
    ])
      assert.match(
        JSON.stringify(await call('create_book', manuscript)),
        /A book holds up to .*upload a finished EPUB instead/,
      );
    assert.match(
      JSON.stringify(
        await call('send_document', { file: { download_url: '/Users/me/a.epub', file_id: 'a' } }),
      ),
      /call create_upload_link/,
    );
    const local = output(
      await call('send_document', {
        file: { download_url: 'file:///Users/me/a.epub', file_id: 'a' },
      }),
    );
    assert.equal(local.code, 'FILE_URL_UNSAFE');
    assert.match(String(local.nextStep), /call create_upload_link/);
    const gone = output(await call('send_document', { artifactId: crypto.randomUUID() }));
    assert.match(String(gone.nextStep), /list_artifacts/);
    const book = await f.palim.create('alice', simpleBook);
    f.sql.prepare('DELETE FROM reader_destinations WHERE owner=?').run('alice');
    const homeless = output(await call('send_document', { artifactId: book.artifactId }));
    assert.match(String(homeless.nextStep), /https:\/\/palim\.example\/app#studio-settings/);
    assert.equal(f.sent.length, 0);
  } finally {
    await c.close();
  }
});

test('an app can offer ready-made requests, filled in with the person’s own words', async () => {
  const f = await fixture();
  const c = await connect(f);
  try {
    const { prompts } = await c.client.listPrompts();
    assert.deepEqual(
      prompts.map(({ name }) => name),
      IDEAS.map(({ name }) => name),
    );
    assert.ok(prompts.every(({ title, description }) => title && !description?.includes('{}')));
    const text = async (name: string, args?: Record<string, string>) => {
      const { messages } = await c.client.getPrompt({ name, arguments: args });
      const content = messages[0]!.content;
      assert.equal(messages.length, 1);
      assert.equal(messages[0]!.role, 'user');
      return content.type === 'text' ? content.text : '';
    };
    assert.match(
      await text('trip_guide', { place: 'Kyoto $& Nara' }),
      /my trip to Kyoto \$& Nara and/,
    );
    assert.match(
      await text('chat_to_book'),
      /^Turn this chat into .*\n\nUse Palim\. Read get_guide/,
    );
    await assert.rejects(text('trip_guide'), /place/);
    assert.equal(f.sent.length, 0);
  } finally {
    await c.close();
  }
});
