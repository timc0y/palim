import test from 'node:test';
import assert from 'node:assert/strict';
import { Vault } from '../src/vault.js';
import { fixture, simpleBook } from './helpers.js';

const TITLE = 'Plans nobody else should see';
const PDF = `%PDF-1.7\n${TITLE}\n%%EOF`;

function nothingReadable(f: Awaited<ReturnType<typeof fixture>>) {
  const files = [...f.objects.values()].map((bytes) => Buffer.from(bytes));
  const tables = f.sql
    .prepare("SELECT name FROM sqlite_master WHERE type='table'")
    .all()
    .map(({ name }) => f.sql.prepare(`SELECT * FROM "${name}"`).all());
  assert.ok(files.length > 0);
  for (const stored of [...files, Buffer.from(JSON.stringify(tables))])
    for (const secret of [TITLE, '%PDF', 'PK\u0003\u0004', 'PNG\r\n', '<html', '"chapters"'])
      assert.equal(stored.includes(secret), false, `storage reveals ${secret}`);
}

test('a book, its manuscript, preview, cover and title are unreadable in storage', async () => {
  const f = await fixture();
  const book = await f.palim.create('alice', { ...simpleBook, title: TITLE });
  assert.equal(f.objects.size, 4);
  nothingReadable(f);
  const open = async (url: string, part: string) =>
    Buffer.from(
      await (await f.palim.download(new Request(url), book.artifactId, part)).arrayBuffer(),
    );
  assert.equal((await open(book.downloadUrl, 'file')).subarray(0, 2).toString(), 'PK');
  assert.match((await open(book.sourceUrl!, 'source')).toString(), new RegExp(TITLE));
  assert.match((await open(book.previewUrl!, 'preview')).toString(), new RegExp(TITLE));
  assert.equal((await open(book.coverUrl!, 'cover')).subarray(1, 4).toString(), 'PNG');
});

test('a forwarded file is unreadable in storage and leaves byte for byte', async () => {
  const f = await fixture();
  const original = new TextEncoder().encode(PDF);
  const file = await f.palim.upload('alice', original, `${TITLE}.pdf`);
  nothingReadable(f);
  await f.palim.send('alice', file.artifactId);
  nothingReadable(f);
  assert.deepEqual(f.sent[0]!.attachments[0]!.content, original);
  assert.equal(f.sent[0]!.attachments[0]!.filename, `${TITLE}.pdf`);
  // The mail provider keeps subjects in its log.
  assert.equal(f.sent[0]!.subject.includes(TITLE), false);
});

test('a stored file opens only under its own name and with the right key', async () => {
  const f = await fixture();
  await f.vault.put('alice/one', 'hello');
  f.objects.set('bob/one', f.objects.get('alice/one')!);
  await assert.rejects(f.vault.get('bob/one'), /can’t be opened/);
  const stranger = new Vault(f.env.BOOKS, 'another-key-of-at-least-thirty-two-characters');
  await assert.rejects(stranger.get('alice/one'), /can’t be opened/);
  await assert.rejects(new Vault(f.env.BOOKS, '').put('alice/two', 'hello'), /not configured/);
  assert.equal(f.objects.has('alice/two'), false);
});
