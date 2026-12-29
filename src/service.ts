import { permissionLabel } from './permissions.js';
import { buildParsedBook, parseManuscript } from './book.js';
import { publicFileUrl, type PublicFileUrl } from './file-url.js';
import { inspectDocument } from './archive.js';
import { DestinationSchema, LIMITS } from './schema.js';
import { invariant, PalimError } from './errors.js';
import {
  MAX_EMAIL_DOCUMENT_BYTES,
  canEmail,
  maskAddress,
  prepareEmail,
  safeFilename,
} from './mail.js';
import { equalToken, hmac, readBytes } from './http.js';
import { sha256 } from './bytes.js';
import { clientName } from './oauth.js';
import { Store } from './store.js';
import type { Asset } from './figures.js';
import type { Artifact, Delivery, Env, User } from './types.js';

// Generated books keep their manuscript, preview and cover beside the EPUB; originals have only the file.
function storedParts({ object_key: key, generated }: Pick<Artifact, 'object_key' | 'generated'>) {
  return generated ? [key, `${key}.source`, `${key}.preview`, `${key}.cover`] : [key];
}
const REJECTED = new Set([
  'E_VALIDATION_ERROR',
  'E_FIELD_MISSING',
  'E_TOO_MANY_RECIPIENTS',
  'E_TOO_MANY_ATTACHMENTS',
  'E_SENDER_NOT_VERIFIED',
  'E_RECIPIENT_NOT_ALLOWED',
  'E_RECIPIENT_SUPPRESSED',
  'E_ACCOUNT_SUSPENDED',
  'E_SENDER_DOMAIN_NOT_AVAILABLE',
  'E_CONTENT_TOO_LARGE',
  'E_RATE_LIMIT_EXCEEDED',
  'E_DAILY_LIMIT_EXCEEDED',
  'E_HEADER_NOT_ALLOWED',
  'E_HEADER_USE_API_FIELD',
  'E_HEADER_VALUE_INVALID',
  'E_HEADER_VALUE_TOO_LONG',
  'E_HEADER_NAME_INVALID',
  'E_HEADERS_TOO_LARGE',
  'E_HEADERS_TOO_MANY',
]);
function errorCode(error: unknown): string | null {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    /^E_[A-Z_]{1,60}$/.test(error.code)
  )
    return error.code;
  return null;
}
export function publicReceipt(row: Delivery) {
  return {
    deliveryId: row.id,
    state: row.state,
    providerMessageId: row.provider_id,
    attachmentSha256: row.sha256,
    destination: row.destination_mask,
    destinationId: row.destination_id ?? null,
    sender: row.sender ?? null,
    artifactId: row.artifact_id,
    createdAt: new Date(row.created_at * 1000).toISOString(),
    errorCode: row.error_code,
    kindleReceipt: 'unverified',
    message:
      row.state === 'submitted'
        ? 'Cloudflare accepted this email submission. Amazon import and device receipt are not confirmed.'
        : row.state === 'rejected'
          ? 'The provider rejected the request. It was not automatically retried.'
          : row.state === 'unknown'
            ? 'The email may or may not have been submitted. No second copy was sent.'
            : 'This delivery is being submitted. Do not resend it.',
  };
}
function imageType(bytes: Uint8Array): Asset['type'] {
  let width = 0,
    height = 0,
    type: Asset['type'];
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length >= 24 && [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b)) {
    type = 'image/png';
    width = v.getUint32(16);
    height = v.getUint32(20);
  } else if (bytes[0] === 255 && bytes[1] === 216) {
    type = 'image/jpeg';
    let p = 2;
    while (p + 4 < bytes.length) {
      if (bytes[p] !== 255) break;
      const marker = bytes[p + 1]!;
      if (marker === 217 || marker === 218) break;
      const size = v.getUint16(p + 2);
      if (size < 2 || p + 2 + size > bytes.length) break;
      if ([192, 193, 194].includes(marker) && size >= 8) {
        height = v.getUint16(p + 5);
        width = v.getUint16(p + 7);
        break;
      }
      p += 2 + size;
    }
  } else throw new PalimError('IMAGE_FORMAT', 'Use a PNG or JPEG image.');
  invariant(
    width > 0 && height > 0 && width * height <= LIMITS.assetPixels,
    'IMAGE_DIMENSIONS',
    'Image dimensions are missing or exceed four million pixels.',
  );
  return type;
}
export class Palim {
  private readonly store: Store;
  constructor(
    readonly env: Env,
    readonly clock: () => number = () => Math.floor(Date.now() / 1000),
  ) {
    this.store = new Store(env.DB, clock);
  }
  private documentSender(user: User): string {
    const domain = /^[^\s@]+@([a-z0-9]+(?:[.-][a-z0-9]+)*\.[a-z]{2,})$/.exec(this.env.SENDER)?.[1];
    invariant(
      domain && /^[a-f0-9]{32}$/.test(user.sender_alias),
      'SENDER_UNAVAILABLE',
      'Your personal sender is unavailable. Nothing was sent.',
    );
    // Account-bound identity, never supplied by a browser or MCP caller; no shared fallback.
    return `p-${user.sender_alias}@${domain}`;
  }
  private async listGrants(owner: string) {
    const provider = this.env.OAUTH_PROVIDER;
    if (!provider) return [];
    const listed = await provider.listUserGrants(owner, { limit: 50 });
    return Promise.all(
      listed.items.map(async (grant) => {
        const meta = grant.metadata as { clientName?: unknown } | null | undefined;
        const storedName = typeof meta?.clientName === 'string' ? meta.clientName.trim() : '';
        return {
          id: grant.id,
          clientName: storedName || (await clientName(this.env.OAUTH_PROVIDER, grant.clientId)),
          scope: grant.scope,
          permissions: grant.scope.map(permissionLabel),
          createdAt: new Date(grant.createdAt * 1000).toISOString(),
        };
      }),
    );
  }
  private async listGrantPages(owner: string, maxPages: number) {
    const provider = this.env.OAUTH_PROVIDER;
    if (!provider) return [];
    const all = [];
    let cursor: string | undefined;
    for (let page = 0; page < maxPages; page++) {
      const listed = await provider.listUserGrants(owner, {
        limit: 50,
        ...(cursor ? { cursor } : {}),
      });
      all.push(...listed.items);
      if (!listed.cursor || listed.items.length === 0) break;
      cursor = listed.cursor;
    }
    return all;
  }
  async revokeGrant(owner: string, grantId: string) {
    await this.store.user(owner);
    const provider = this.env.OAUTH_PROVIDER;
    if (!grantId || grantId.length > 256 || !provider) {
      throw new PalimError('NOT_FOUND', 'Connected agent not found.', 404);
    }
    if (!(await this.listGrantPages(owner, 4)).some((g) => g.id === grantId))
      throw new PalimError('NOT_FOUND', 'Connected agent not found.', 404);
    await provider.revokeGrant(grantId, owner);
    return { revoked: true };
  }
  private async deleteObjects(artifacts: Pick<Artifact, 'object_key' | 'generated'>[]) {
    const keys = artifacts.flatMap(storedParts);
    for (let at = 0; at < keys.length; at += 100)
      await this.env.BOOKS.delete(keys.slice(at, at + 100));
  }
  async deleteAccount(owner: string) {
    await this.store.user(owner);
    // Files first: if storage fails, the account is still there to try again.
    await this.deleteObjects(await this.store.accountArtifactKeys(owner));
    const provider = this.env.OAUTH_PROVIDER;
    if (provider)
      for (const grant of await this.listGrantPages(owner, 10))
        await provider.revokeGrant(grant.id, owner);
    // Then any file that finished uploading in the meantime.
    await this.deleteObjects(await this.store.deleteAccountRows(owner));
    return { deleted: true };
  }
  async verifyDestination(owner: string, destinationId?: string) {
    const user = await this.store.user(owner);
    const selectedId = destinationId ?? user.default_destination_id;
    invariant(
      selectedId,
      'DESTINATION_REQUIRED',
      'Open the Palim workspace and save a Kindle address first.',
    );
    return this.store.destination(owner, selectedId);
  }
  async account(owner: string) {
    const user = await this.store.user(owner);
    const sendStates = await this.store.sendStates(owner);
    const readers = await this.store.destinations(owner);
    const defaultReader = readers.find((d) => d.id === user.default_destination_id);
    return {
      id: owner,
      name: user.name,
      destination: defaultReader ? maskAddress(defaultReader.email) : null,
      defaultDestinationId: user.default_destination_id,
      destinations: readers.map((d) => ({
        id: d.id,
        label: d.label,
        email: d.email,
        isDefault: d.id === user.default_destination_id,
      })),
      sender: this.documentSender(user),
      hasMcpToken: !!user.mcp_token_digest,
      grants: await this.listGrants(owner),
      limits: {
        renders: user.daily_render_limit,
        sends: user.daily_send_limit,
        uploads: LIMITS.uploads,
        emailUploadBytes: MAX_EMAIL_DOCUMENT_BYTES,
        retentionHours: LIMITS.retention / 3600,
      },
      artifacts: await Promise.all(
        (await this.store.artifacts(owner)).map(async (a) => ({
          ...(await this.artifactResult(a)),
          sendState: sendStates.get(a.id) ?? ('none' as const),
        })),
      ),
    };
  }
  private async artifactResult(a: Artifact) {
    const linkExpiry = Math.min(a.expires_at, this.clock() + LIMITS.linkSeconds);
    return {
      artifactId: a.id,
      kind: a.kind,
      filename: a.filename,
      mimeType: a.type,
      bytes: a.bytes,
      sha256: a.sha256,
      generated: !!a.generated,
      emailEligible: a.kind === 'document' && canEmail(a.bytes),
      expiresAt: new Date(a.expires_at * 1000).toISOString(),
      linksExpireAt: new Date(linkExpiry * 1000).toISOString(),
      downloadUrl: await this.link(a, 'file', linkExpiry),
      sourceUrl: a.generated ? await this.link(a, 'source', linkExpiry) : null,
      previewUrl: a.generated ? await this.link(a, 'preview', linkExpiry) : null,
      coverUrl: a.generated ? await this.link(a, 'cover', linkExpiry) : null,
    };
  }
  private async link(
    a: Artifact,
    part: 'file' | 'source' | 'preview' | 'cover',
    expires: number,
  ): Promise<string> {
    const signature = await hmac(
      this.env.SIGNING_SECRET,
      `${a.owner}\n${a.id}\n${part}\n${expires}`,
    );
    return `${this.env.ORIGIN}/download/${a.id}/${part}?owner=${encodeURIComponent(a.owner)}&expires=${expires}&signature=${signature}`;
  }
  async download(request: Request, id: string, part: string): Promise<Response> {
    invariant(
      ['file', 'source', 'preview', 'cover'].includes(part),
      'NOT_FOUND',
      'No such download.',
    );
    const u = new URL(request.url),
      owner = u.searchParams.get('owner') ?? '',
      expires = u.searchParams.get('expires') ?? '',
      signature = u.searchParams.get('signature') ?? '';
    invariant(
      /^\d{10}$/.test(expires) &&
        Number(expires) > this.clock() &&
        Number(expires) <= this.clock() + LIMITS.linkSeconds &&
        signature.length === 64,
      'LINK_EXPIRED',
      'This private link expired. Open Palim to obtain a fresh link.',
    );
    invariant(
      equalToken(
        signature,
        await hmac(this.env.SIGNING_SECRET, `${owner}\n${id}\n${part}\n${expires}`),
      ),
      'ACCESS_DENIED',
      'This private link is invalid.',
    );
    const a = await this.store.artifact(owner, id);
    invariant(
      part === 'file' || a.generated === 1,
      'NOT_FOUND',
      'This original has no generated source or preview.',
    );
    const object = await this.env.BOOKS.get(a.object_key + (part === 'file' ? '' : `.${part}`));
    if (!object)
      throw new PalimError('ARTIFACT_NOT_FOUND', 'This file is no longer available.', 404);
    const type =
      part === 'source'
        ? 'application/json'
        : part === 'preview'
          ? 'text/html; charset=utf-8'
          : part === 'cover'
            ? 'image/png'
            : a.type;
    const headers = new Headers({
      'Content-Type': type,
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    });
    if (part === 'cover') return new Response(object.body, { headers });
    if (part !== 'preview') {
      const name = part === 'source' ? 'manuscript.json' : a.filename;
      const ascii = name.replace(/[^a-zA-Z0-9._ -]/gu, '_');
      headers.set(
        'Content-Disposition',
        `attachment; filename="${ascii}"` +
          (name === ascii ? '' : `; filename*=UTF-8''${encodeURIComponent(name)}`),
      );
    } else
      headers.set(
        'Content-Security-Policy',
        `sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src ${this.env.ORIGIN}/fonts/; base-uri 'none'; form-action 'none'; frame-ancestors 'self'`,
      );
    return new Response(object.body, { headers });
  }
  private artifactIdentity(owner: string) {
    const id = crypto.randomUUID();
    const created = this.clock();
    return {
      id,
      owner,
      object_key: `${owner}/${id}`,
      created_at: created,
      expires_at: created + LIMITS.retention,
    };
  }
  async upload(owner: string, bytes: Uint8Array, filename: string, image = false) {
    await this.store.user(owner);
    await this.store.admit(owner, 'upload');
    return this.saveUpload(owner, bytes, filename, image);
  }
  private async saveUpload(owner: string, bytes: Uint8Array, filename: string, image = false) {
    invariant(
      bytes.length > 0 && bytes.length <= LIMITS.upload,
      'FILE_SIZE',
      'Supply a file up to 20 MiB.',
    );
    const info = image
      ? { type: imageType(bytes), sha256: await sha256(bytes), bytes: bytes.length }
      : await inspectDocument(bytes);
    const a: Artifact = {
      ...this.artifactIdentity(owner),
      kind: image ? 'image' : 'document',
      filename: image
        ? `image.${info.type === 'image/png' ? 'png' : 'jpg'}`
        : safeFilename(filename, info.type),
      type: info.type,
      sha256: info.sha256,
      bytes: bytes.length,
      generated: 0,
    };
    await this.env.BOOKS.put(a.object_key, bytes, { httpMetadata: { contentType: a.type } });
    try {
      await this.store.putArtifact(a);
    } catch (e) {
      await this.env.BOOKS.delete(a.object_key);
      throw e;
    }
    return this.artifactResult(a);
  }
  async create(owner: string, value: unknown) {
    await this.store.user(owner);
    const book = parseManuscript(value);
    await this.store.admit(owner, 'render');
    const assets = new Map<string, Asset>();
    let total = 0;
    for (const f of book.figures) {
      if (f.kind !== 'image' || assets.has(f.assetId)) continue;
      const a = await this.store.artifact(owner, f.assetId);
      invariant(
        a.kind === 'image' && (a.type === 'image/png' || a.type === 'image/jpeg'),
        'IMAGE_FORMAT',
        'The supplied asset is not an image.',
      );
      total += a.bytes;
      invariant(
        total <= LIMITS.assetsTotal,
        'ASSETS_TOO_LARGE',
        'Reduce image assets below 8 MiB in total.',
      );
      const object = await this.env.BOOKS.get(a.object_key);
      invariant(object, 'MISSING_ASSET', 'A figure has expired.');
      assets.set(f.assetId, { bytes: new Uint8Array(await object.arrayBuffer()), type: a.type });
    }
    const built = await buildParsedBook(
      book,
      assets,
      new Date(this.clock() * 1000),
      this.env.BUILD_REVISION,
    );
    const a: Artifact = {
      ...this.artifactIdentity(owner),
      kind: 'document',
      filename: built.filename,
      type: 'application/epub+zip',
      sha256: built.hash,
      bytes: built.bytes.length,
      generated: 1,
    };
    const key = a.object_key;
    try {
      await this.env.BOOKS.put(key, built.bytes);
      await this.env.BOOKS.put(`${key}.source`, built.source);
      await this.env.BOOKS.put(`${key}.preview`, built.preview);
      await this.env.BOOKS.put(`${key}.cover`, built.cover);
      await this.store.putArtifact(a);
    } catch (e) {
      await this.env.BOOKS.delete(storedParts(a));
      throw e;
    }
    return {
      ...(await this.artifactResult(a)),
      wordCount: built.wordCount,
      warnings: built.warnings,
    };
  }
  async importHostFile(
    owner: string,
    file: { download_url: string | PublicFileUrl; filename: string },
    image = false,
  ) {
    await this.store.user(owner);
    // A branded URL was already validated by the caller's preflight; a raw string is validated here.
    const url =
      typeof file.download_url === 'string' ? publicFileUrl(file.download_url) : file.download_url;
    await this.store.admit(owner, 'upload');
    const response = await fetch(url, {
      redirect: 'manual',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(20000),
    });
    invariant(
      response.ok,
      'FILE_UNAVAILABLE',
      'The host could not provide this file. Reattach it or upload it in Palim.',
    );
    return this.saveUpload(owner, await readBytes(response, LIMITS.upload), file.filename, image);
  }
  async send(owner: string, artifactId: string, resendOf?: string, destinationId?: string) {
    const user = await this.store.user(owner),
      a = await this.store.artifact(owner, artifactId);
    invariant(a.kind === 'document', 'DOCUMENT_REQUIRED', 'Choose an EPUB or PDF document.');
    invariant(
      canEmail(a.bytes),
      'EMAIL_TOO_LARGE',
      'This original is too large for Cloudflare email. It has not been changed or sent. Download it for Amazon’s web uploader.',
    );
    if (resendOf) {
      const previous = await this.store.delivery(owner, resendOf);
      invariant(
        previous.purpose === 'document' && previous.sha256 === a.sha256,
        'RESEND_MISMATCH',
        'A resend must refer to this same document.',
      );
      invariant(
        previous.state !== 'submitting',
        'DELIVERY_IN_PROGRESS',
        'This send is still in progress.',
      );
    }
    const defaultKey = destinationId
      ? null
      : await sha256(`${owner}\n${a.sha256}\ndefault-intent\n${resendOf ?? 'original'}`);
    const priorDefault = defaultKey ? await this.store.defaultIntent(owner, defaultKey) : null;
    if (priorDefault) return this.repeatReceipt(owner, priorDefault.id);
    const selectedId = destinationId ?? user.default_destination_id;
    invariant(
      selectedId,
      'DESTINATION_REQUIRED',
      'Open the Palim workspace and save a Kindle address first.',
    );
    const selected = await this.store.destination(owner, selectedId);
    const key = await sha256(`${owner}\n${a.sha256}\n${selected.id}\n${resendOf ?? 'original'}`);
    const previous = await this.store.deliveryByKey(owner, key);
    if (previous) {
      const frozen = defaultKey
        ? await this.store.bindDefaultIntent(owner, previous.id, defaultKey)
        : previous;
      return this.repeatReceipt(owner, frozen.id);
    }
    if (this.env.PAUSE_DELIVERY === 'true')
      throw new PalimError(
        'DELIVERY_PAUSED',
        'Kindle email is paused. No new email was sent. You can still download your file.',
        503,
      );
    const object = await this.env.BOOKS.get(a.object_key);
    invariant(object, 'ARTIFACT_NOT_FOUND', 'This document has expired.');
    const bytes = new Uint8Array(await object.arrayBuffer());
    const r = await this.newReceipt(owner, key, a.sha256, selected.email, a.id, resendOf);
    const sender = this.documentSender(user);
    const payload = await prepareEmail({
      bytes,
      expectedHash: a.sha256,
      type: a.type,
      filename: a.filename,
      from: sender,
      to: selected.email,
      receiptId: r.id,
    });
    r.sender = sender;
    r.destination_id = selected.id;
    r.default_intent_key = defaultKey;
    if (!(await this.store.reserveDelivery(r, user.sender_alias))) {
      const existing =
        (defaultKey && (await this.store.defaultIntent(owner, defaultKey))) ||
        (await this.store.deliveryByKey(owner, key));
      if (existing) {
        const frozen = defaultKey
          ? await this.store.bindDefaultIntent(owner, existing.id, defaultKey)
          : existing;
        return this.repeatReceipt(owner, frozen.id);
      }
      throw new PalimError(
        'SEND_LIMIT',
        'No new email was sent. Check the saved Kindle address. If it’s correct, the sending allowance may be full. Try again later.',
        429,
      );
    }
    await this.submit(r.id, payload);
    return { ...publicReceipt(await this.store.delivery(owner, r.id)), alreadyRequested: false };
  }
  // The same file and Kindle return their first receipt. Say so, or a repeat looks like a new email.
  private async repeatReceipt(owner: string, id: string) {
    return {
      ...publicReceipt(await this.store.delivery(owner, id)),
      alreadyRequested: true,
      latestDeliveryId: await this.store.latestCopy(owner, id),
    };
  }
  private async newReceipt(
    owner: string,
    key: string,
    hash: string,
    to: string,
    artifact: string,
    resendOf?: string,
  ): Promise<Omit<Delivery, 'created_at' | 'updated_at'>> {
    return {
      id: crypto.randomUUID(),
      owner,
      send_key: key,
      purpose: 'document',
      artifact_id: artifact,
      sha256: hash,
      destination_hash: await hmac(this.env.SIGNING_SECRET, to),
      destination_mask: maskAddress(to),
      state: 'submitting',
      provider_id: null,
      error_code: null,
      resend_of: resendOf ?? null,
    };
  }
  private async submit(id: string, payload: Parameters<Env['EMAIL']['send']>[0]) {
    let messageId: string | null = null;
    try {
      const result = await this.env.EMAIL.send(payload);
      if (typeof result.messageId === 'string' && result.messageId.length > 0)
        messageId = result.messageId;
    } catch (error) {
      const code = errorCode(error);
      await this.store.outcome(id, code && REJECTED.has(code) ? 'rejected' : 'unknown', null, code);
      return;
    }
    // A provider success without a receipt id is honest ambiguity, never proof of submission.
    await this.store.outcome(id, messageId ? 'submitted' : 'unknown', messageId, null);
  }
  async user(owner: string): Promise<User> {
    return this.store.user(owner);
  }
  async delivery(owner: string, deliveryId: string): Promise<Delivery> {
    await this.store.user(owner);
    return this.store.delivery(owner, deliveryId);
  }
  async artifactView(owner: string, artifactId: string) {
    await this.store.user(owner);
    return this.artifactResult(await this.store.artifact(owner, artifactId));
  }
  async artifactList(owner: string) {
    await this.store.user(owner);
    // Recovery reads only: the store already bounds the list to 30 unexpired
    // owned artifacts, and artifactResult refreshes each link without rendering,
    // importing or sending anything.
    return {
      artifacts: await Promise.all(
        (await this.store.artifacts(owner)).map((a) => this.artifactResult(a)),
      ),
    };
  }
  async listDestinations(owner: string) {
    const user = await this.store.user(owner);
    const destinations = (await this.store.destinations(owner)).map(({ id, label }) => ({
      id,
      label,
      isDefault: id === user.default_destination_id,
    }));
    return {
      destinations,
      defaultDestinationId: destinations.find((d) => d.isDefault)?.id ?? null,
      setupUrl: `${this.env.ORIGIN}/app#studio-settings`,
    };
  }
  async setDefaultDestination(owner: string, id: string): Promise<void> {
    await this.store.user(owner);
    await this.store.setDefaultDestination(owner, id);
  }
  async removeDestination(owner: string, id: string): Promise<void> {
    await this.store.user(owner);
    await this.store.removeDestination(owner, id);
  }
  private readerInput(email: unknown, label: string) {
    const parsed = DestinationSchema.safeParse({ email });
    if (!parsed.success)
      throw new PalimError('KINDLE_ADDRESS', 'Enter your Amazon @kindle.com document address.');
    invariant(
      label.trim().length <= 40,
      'READER_LABEL',
      'Use up to 40 characters for the Kindle nickname.',
    );
    return { email: parsed.data.email, label: label.trim() };
  }
  async saveDestination(owner: string, email: unknown, label = '') {
    await this.store.user(owner);
    const value = this.readerInput(email, label);
    const saved = await this.store.saveDestination(owner, value.email, value.label);
    return {
      id: saved.id,
      label: saved.label,
      email: saved.email,
    };
  }
  async remove(owner: string, id: string) {
    await this.store.user(owner);
    const a = await this.store.artifact(owner, id);
    await this.env.BOOKS.delete(storedParts(a));
    await this.store.removeArtifact(owner, id);
    return { deleted: true };
  }
  async cleanup() {
    // Rows first: a storage fault must not keep expired sessions and receipts alive.
    await this.store.sweep();
    const expired = await this.store.expiredArtifacts();
    // Keep the rows available for retry if any object deletion fails.
    await this.deleteObjects(expired);
    const deletedArtifacts = await this.store.deleteExpiredArtifacts(expired.map((a) => a.id));
    return { deletedArtifacts };
  }
}
