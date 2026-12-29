import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { authRoute, returnPath, session } from '../src/auth.js';
import { buildBook } from '../src/book.js';
import { mcpFetch } from '../src/mcp.js';
import { rasterize } from '../src/raster.js';
import { BookSchema, LIMITS } from '../src/schema.js';
import { reportCapacity } from '../src/status.js';
import { fixture, pdf, sampleImage } from './helpers.js';

// Each of these reproduces a defect found by review before the fix beside it.

const DAY = 86_400_000;
const pngSize = (png: Uint8Array) => {
  const view = new DataView(png.buffer, png.byteOffset);
  return { width: view.getUint32(16), height: view.getUint32(20) };
};

test('a return path cannot leave the site through dot segments', () => {
  for (const path of ['/.//evil.example/x', '/a/..//evil.example', '//evil.example', '/\\evil'])
    assert.equal(returnPath(path), '/app', path);
  assert.equal(returnPath('/authorize?client_id=a'), '/authorize?client_id=a');
});

test('a session ends seven days after sign-in, however often it is used', async (t) => {
  const f = await fixture();
  const headers = { Cookie: await f.session('alice') };
  const read = () => session(new Request(f.env.ORIGIN, { headers }), f.env);
  const expiry = () =>
    String(f.sql.prepare('SELECT expiresAt FROM auth_sessions').get()!.expiresAt);
  const first = expiry();
  const start = Date.now();
  t.mock.timers.enable({ apis: ['Date'], now: start + 6.5 * DAY });
  assert.equal(await read(), 'alice');
  assert.equal(expiry(), first, 'using a session does not extend it');
  t.mock.timers.setTime(start + 7 * DAY + 60_000);
  assert.equal(await read(), null);
});

test('a client opening an event stream is told there is none', async () => {
  const f = await fixture();
  const request = new Request(f.env.ORIGIN + '/mcp', { headers: { Accept: 'text/event-stream' } });
  const response = await Promise.race([
    mcpFetch(request, f.env, 'alice', ['books:read']),
    new Promise<null>((resolve) => setTimeout(resolve, 1000, null)),
  ]);
  assert.equal(response?.status, 405);
  assert.equal(response.headers.get('Allow'), 'POST');
});

test('deleting an account removes a file that finishes uploading meanwhile, and its mail identity', async () => {
  const f = await fixture();
  const first = await f.palim.upload('alice', pdf(), 'first.pdf');
  await f.palim.send('alice', first.artifactId);
  const remove = f.env.BOOKS.delete.bind(f.env.BOOKS);
  let late = false;
  f.env.BOOKS.delete = async (keys) => {
    await remove(keys);
    if (late) return;
    late = true;
    await f.palim.upload('alice', pdf(), 'late.pdf');
  };
  await f.palim.deleteAccount('alice');
  assert.deepEqual([...f.objects.keys()], []);
  const attempts = f.sql.prepare('SELECT owner FROM mail_attempts').all();
  assert.equal(attempts.length, 1, 'the shared sending limit still counts it');
  assert.equal(attempts[0]!.owner, null);
});

test('a storage fault does not keep expired records alive', async () => {
  const f = await fixture();
  await f.palim.upload('alice', pdf(), 'a.pdf');
  f.setTime(f.clock() + 3 * 86_400);
  f.env.BOOKS.delete = async () => {
    throw new Error('storage unavailable');
  };
  await assert.rejects(f.palim.cleanup(), /storage unavailable/);
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM operations').get()!.n, 0);
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM artifacts').get()!.n, 1, 'kept for retry');
});

test('capacity logs count only accounts made today', async (t) => {
  const f = await fixture();
  await f.session('alice');
  const logged: Record<string, unknown>[] = [];
  t.mock.method(console, 'info', (entry: Record<string, unknown>) => logged.push(entry));
  t.mock.method(console, 'warn', (entry: Record<string, unknown>) => logged.push(entry));
  const madeOn = (date: Date) =>
    f.sql.prepare('UPDATE auth_users SET createdAt=?').run(date.toISOString());
  madeOn(new Date('2020-01-01'));
  await reportCapacity(f.env);
  madeOn(new Date());
  await reportCapacity(f.env);
  assert.deepEqual(
    logged.map((entry) => entry.registrationsToday),
    [0, 1],
  );
});

test('the manuscript limit counts characters, not JSON escapes', () => {
  const chapters = (size: number) =>
    Array.from({ length: 5 }, (_, i) => ({ title: `Part ${i}`, markdown: '"\n'.repeat(size / 2) }));
  const book = { title: 'Quotes', language: 'en' };
  assert.ok(JSON.stringify(chapters(45_000)).length > LIMITS.manuscript);
  assert.equal(BookSchema.safeParse({ ...book, chapters: chapters(45_000) }).success, true);
  assert.equal(BookSchema.safeParse({ ...book, chapters: chapters(50_000) }).success, false);
  // A full-length Japanese manuscript, escaped by the client, still fits the request.
  assert.ok(LIMITS.manuscriptBytes >= '\\u6f22'.length * LIMITS.manuscript);
});

test('a long, narrow drawing keeps its shape within the pixel budget', async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="1720"/>';
  const { width, height } = pngSize(await rasterize(svg));
  assert.ok(height <= 5200, `${height}`);
  assert.ok(Math.abs(height / width - 17.2) < 0.2, 'not squashed');
});

test('markdown cannot smuggle characters XML forbids, or a dead figure link', async () => {
  const chapter = (markdown: string) => ({
    title: 'Test',
    language: 'en',
    chapters: [{ title: 'One', markdown }],
  });
  const book = await buildBook(chapter('Before&#12;after and &#1; more.'));
  const zip = await JSZip.loadAsync(book.bytes);
  const page = await zip.file('EPUB/chapter-1.xhtml')!.async('text');
  assert.doesNotMatch(page, /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/);
  assert.match(page, /Beforeafter/);
  await assert.rejects(buildBook(chapter('[see](figure:missing)')), /Place a figure with/);
});

test('one image repeated many times cannot build an enormous preview', async () => {
  const assetId = '00000000-0000-4000-8000-000000000009';
  const source = sampleImage();
  // Valid pixels followed by padding, so the file is large and cheap to make.
  const bytes = new Uint8Array(4 * 1024 * 1024);
  bytes.set(source);
  const image = { id: 'photo', kind: 'image', alt: 'A photo', caption: 'A photo.', assetId };
  const book = (times: number) =>
    buildBook(
      {
        title: 'Repeats',
        language: 'en',
        chapters: [{ title: 'One', markdown: '![Photo](figure:photo)\n\n'.repeat(times) }],
        figures: [image],
      },
      new Map([[assetId, { bytes, type: 'image/png' as const }]]),
    );
  assert.ok((await book(2)).preview.length > 0);
  await assert.rejects(book(12), /appears too many times/);
});

test('sign-out sends people back to this site only', async () => {
  const f = await fixture();
  const response = await authRoute(
    new Request(f.env.ORIGIN + '/auth/logout?returnTo=/.//evil.example/x', {
      method: 'POST',
      headers: { Origin: f.env.ORIGIN, Cookie: await f.session('alice') },
    }),
    f.env,
  );
  assert.equal(response!.headers.get('Location'), '/app');
});
