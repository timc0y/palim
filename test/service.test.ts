import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, pdf, simpleBook, NOW } from './helpers.js';
import { buildBook } from '../src/book.js';
import { MAX_EMAIL_DOCUMENT_BYTES, prepareEmail, messageBudget, canEmail } from '../src/mail.js';
import { LIMITS } from '../src/schema.js';
import { sha256 } from '../src/bytes.js';

test('schema rejection explains the repair and costs no render allowance', async () => {
  const f = await fixture();
  const before = (await f.palim.account('alice')).limits.renders;
  const bad = {
    ...simpleBook,
    chapters: [{ title: 'Figures', markdown: '![x](figure:curve)' }],
    figures: [
      {
        kind: 'plot',
        id: 'curve',
        alt: 'a',
        caption: 'c',
        series: [{ label: 'WAL', values: [1, 2, 3], band: [0.5, 0.5] }],
      },
    ],
  };
  await assert.rejects(f.palim.create('alice', bad), (error: unknown) => {
    const e = error as { code?: string; message?: string };
    assert.equal(e.code, 'INVALID_MANUSCRIPT');
    // The caller can locate the failing figure and learn the repair.
    assert.match(e.message ?? '', /figures\.0\.series\.0\.band/);
    assert.match(e.message ?? '', /one value per sample/);
    // No manuscript content, stack trace or infrastructure detail leaks.
    assert.doesNotMatch(e.message ?? '', /SELECT|INSERT|at Object|node_modules/);
    return true;
  });
  const after = (await f.palim.account('alice')).limits.renders;
  assert.equal(after, before);
});

test('an operator allowance affects only its account and preserves attempts and shared budgets', async () => {
  const f = await fixture();
  const a = await f.palim.upload('alice', pdf(), 'Manual.pdf');
  let receipt = await f.palim.send('alice', a.artifactId);
  f.sql.prepare('UPDATE users SET daily_send_limit=20 WHERE id=?').run('alice');
  assert.equal((await f.palim.account('alice')).limits.sends, 20);
  f.sql.prepare('UPDATE users SET daily_send_limit=5 WHERE id=?').run('bob');
  assert.equal((await f.palim.account('bob')).limits.sends, 5);
  for (let i = 1; i < 20; i++)
    receipt = await f.palim.send('alice', a.artifactId, receipt.deliveryId);
  await assert.rejects(f.palim.send('alice', a.artifactId, receipt.deliveryId), /allowance/);
  assert.equal(
    f.sql.prepare('SELECT COUNT(*) AS n FROM deliveries WHERE owner=?').get('alice')!.n,
    20,
  );
  assert.equal(
    f.sql.prepare('SELECT COUNT(*) AS n FROM mail_attempts WHERE owner=?').get('alice')!.n,
    20,
  );
  const b = await f.palim.upload('bob', pdf(), 'Other.pdf');
  let other = await f.palim.send('bob', b.artifactId);
  for (let i = 1; i < 5; i++) other = await f.palim.send('bob', b.artifactId, other.deliveryId);
  await assert.rejects(f.palim.send('bob', b.artifactId, other.deliveryId), /allowance/);
});

test('original EPUB is stored and forwarded byte for byte without authoring', async () => {
  const f = await fixture();
  const original = (await buildBook(simpleBook)).bytes;
  const uploaded = await f.palim.upload('alice', original, 'Original.epub');
  const receipt = await f.palim.send('alice', uploaded.artifactId);
  assert.equal(receipt.state, 'submitted');
  assert.equal(f.sent.length, 1);
  const attached = Buffer.from(f.sent[0]!.attachments[0]!.content);
  assert.deepEqual(attached, Buffer.from(original));
  assert.equal(await sha256(attached), uploaded.sha256);
  assert.equal(receipt.kindleReceipt, 'unverified');
});
test('the account lists each file with the state of its latest send', async () => {
  const f = await fixture();
  const sent = await f.palim.upload('alice', pdf(), 'sent.pdf');
  const kept = await f.palim.create('alice', simpleBook);
  await f.palim.send('alice', sent.artifactId);
  const states = new Map(
    (await f.palim.account('alice')).artifacts.map((a) => [a.artifactId, a.sendState]),
  );
  assert.equal(states.get(sent.artifactId), 'submitted');
  const times = (await f.palim.account('alice')).artifacts.map((a) => a.sentAt);
  assert.deepEqual(times.sort(), [new Date(NOW * 1000).toISOString(), null].sort());
  assert.equal(states.get(kept.artifactId), 'none');
  assert.deepEqual((await f.palim.account('bob')).artifacts, []);
});
test('PDF follows the same byte-preserving path', async () => {
  const f = await fixture();
  const bytes = pdf();
  const a = await f.palim.upload('alice', bytes, 'Manual.pdf');
  await f.palim.send('alice', a.artifactId);
  assert.deepEqual(Buffer.from(f.sent[0]!.attachments[0]!.content), Buffer.from(bytes));
});
test('creating a draft never sends an email', async () => {
  const f = await fixture();
  const a = await f.palim.create('alice', simpleBook);
  assert.equal(a.generated, true);
  assert.ok(a.previewUrl);
  assert.ok(a.sourceUrl);
  assert.equal(f.sent.length, 0);
});
test('a generated book serves its real cover and removes it with the book', async () => {
  const f = await fixture();
  const a = await f.palim.create('alice', simpleBook);
  const cover = await f.palim.download(new Request(a.coverUrl!), a.artifactId, 'cover');
  assert.equal(cover.headers.get('Content-Type'), 'image/png');
  assert.equal(cover.headers.get('Content-Disposition'), null);
  const png = new Uint8Array(await cover.arrayBuffer());
  assert.deepEqual([...png.slice(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  const preview = await f.palim.download(new Request(a.previewUrl!), a.artifactId, 'preview');
  assert.ok((await preview.text()).includes(Buffer.from(png).toString('base64')));

  const original = await f.palim.upload('alice', pdf(), 'manual.pdf');
  assert.equal(original.coverUrl, null);

  await f.palim.remove('alice', a.artifactId);
  await assert.rejects(
    f.palim.download(new Request(a.coverUrl!), a.artifactId, 'cover'),
    (error: unknown) => (error as { code?: string }).code === 'ARTIFACT_NOT_FOUND',
  );
});
test('repeat and concurrent requests submit only once', async () => {
  const f = await fixture();
  const a = await f.palim.upload('alice', pdf(), 'manual.pdf');
  const receipts = await Promise.all(
    Array.from({ length: 8 }, () => f.palim.send('alice', a.artifactId)),
  );
  assert.equal(f.sent.length, 1);
  assert.equal(new Set(receipts.map((r) => r.deliveryId)).size, 1);
  assert.equal(receipts.filter((r) => !r.alreadyRequested).length, 1);
  assert.equal((await f.palim.send('alice', a.artifactId)).alreadyRequested, true);
});
test('timeout is unknown and ordinary retry does not send again', async () => {
  const f = await fixture();
  let calls = 0;
  f.env.EMAIL.send = async () => {
    calls++;
    throw new Error('secret provider details');
  };
  const a = await f.palim.upload('alice', pdf(), 'a.pdf');
  const first = await f.palim.send('alice', a.artifactId),
    second = await f.palim.send('alice', a.artifactId);
  assert.equal(first.state, 'unknown');
  assert.equal(second.deliveryId, first.deliveryId);
  assert.equal(calls, 1);
  assert.doesNotMatch(JSON.stringify(first), /secret provider/);
});
test('known boundary rejection stays rejected; no automatic resend', async () => {
  const f = await fixture();
  f.env.EMAIL.send = async () => {
    throw Object.assign(new Error('hidden'), { code: 'E_SENDER_NOT_VERIFIED' });
  };
  const a = await f.palim.upload('alice', pdf(), 'a.pdf');
  assert.equal((await f.palim.send('alice', a.artifactId)).state, 'rejected');
});
test('explicit resend gets a separate receipt, repeated same resend stays idempotent', async () => {
  const f = await fixture();
  const a = await f.palim.upload('alice', pdf(), 'a.pdf');
  const first = await f.palim.send('alice', a.artifactId),
    second = await f.palim.send('alice', a.artifactId, first.deliveryId),
    again = await f.palim.send('alice', a.artifactId, first.deliveryId);
  assert.notEqual(second.deliveryId, first.deliveryId);
  assert.equal(again.deliveryId, second.deliveryId);
  assert.equal(f.sent.length, 2);
  // A plain repeat still returns the first receipt, and names the copy a further resend must follow.
  const repeat = await f.palim.send('alice', a.artifactId);
  assert.equal(repeat.deliveryId, first.deliveryId);
  assert.ok('latestDeliveryId' in repeat);
  assert.equal(repeat.latestDeliveryId, second.deliveryId);
  const third = await f.palim.send('alice', a.artifactId, repeat.latestDeliveryId);
  assert.equal(third.alreadyRequested, false);
  assert.equal(f.sent.length, 3);
});
test('no reader means no send', async () => {
  const f = await fixture();
  f.sql.prepare('UPDATE users SET default_destination_id=NULL WHERE id=?').run('alice');
  const a = await f.palim.upload('alice', pdf(), 'a.pdf');
  await assert.rejects(f.palim.send('alice', a.artifactId), /No default Kindle/);
  assert.equal(f.sent.length, 0);
});
test('tenant isolation covers sending, files and receipts', async () => {
  const f = await fixture();
  const a = await f.palim.upload('alice', pdf(), 'a.pdf');
  await assert.rejects(f.palim.send('bob', a.artifactId), /belongs to another/);
  await assert.rejects(f.store.artifact('bob', a.artifactId));
  const r = await f.palim.send('alice', a.artifactId);
  await assert.rejects(f.store.delivery('bob', r.deliveryId), /No accessible/);
  assert.equal(f.sent.length, 1);
});
test('tampered storage is detected before email submission', async () => {
  const f = await fixture();
  const a = await f.palim.upload('alice', pdf(), 'a.pdf');
  const row = await f.store.artifact('alice', a.artifactId);
  f.objects.get(row.object_key)![40]! ^= 1;
  await assert.rejects(f.palim.send('alice', a.artifactId), /can’t be opened/);
  assert.equal(f.sent.length, 0);
});
test('encoded email budget is conservative and enforced before submission', async () => {
  assert.ok(messageBudget(MAX_EMAIL_DOCUMENT_BYTES) <= LIMITS.message);
  assert.equal(canEmail(MAX_EMAIL_DOCUMENT_BYTES), true);
  assert.equal(canEmail(MAX_EMAIL_DOCUMENT_BYTES + 1), false);
  const f = await fixture();
  const bytes = new Uint8Array(MAX_EMAIL_DOCUMENT_BYTES + 1);
  bytes.set(pdf());
  const a = await f.palim.upload('alice', bytes, 'large.pdf');
  assert.equal((await f.palim.account('alice')).limits.emailUploadBytes, MAX_EMAIL_DOCUMENT_BYTES);
  assert.equal(a.emailEligible, false);
  await assert.rejects(f.palim.send('alice', a.artifactId), /too large/);
  assert.equal(f.sent.length, 0);
  assert.equal((await f.store.artifact('alice', a.artifactId)).bytes, bytes.length);
});
test('source file and artifact signatures are private and short lived', async () => {
  const f = await fixture();
  const a = await f.palim.create('alice', simpleBook);
  const url = new URL(a.downloadUrl);
  assert.equal((await f.palim.download(new Request(url), a.artifactId, 'file')).status, 200);
  url.searchParams.set('owner', 'bob');
  await assert.rejects(f.palim.download(new Request(url), a.artifactId, 'file'), /invalid/);
  f.setTime(NOW + 901);
  await assert.rejects(
    f.palim.download(new Request(a.downloadUrl), a.artifactId, 'file'),
    /expired/,
  );
});
test('render quota is atomic under concurrent requests', async () => {
  const f = await fixture();
  const results = await Promise.allSettled(
    Array.from({ length: 24 }, () => f.store.admit('alice', 'render')),
  );
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 20);
  assert.equal(
    f.sql.prepare("SELECT COUNT(*) n FROM operations WHERE owner='alice' AND kind='render'").get()!
      .n,
    20,
  );
});
test('account creation allowance preserves attempts and other account and shared limits', async () => {
  const f = await fixture();
  f.sql.prepare('UPDATE users SET daily_render_limit=5 WHERE id=?').run('alice');
  f.sql.prepare('UPDATE users SET daily_render_limit=5 WHERE id=?').run('bob');
  for (let i = 0; i < 5; i++) await f.store.admit('alice', 'render');
  await assert.rejects(f.palim.create('alice', simpleBook), /daily book creation limit/);
  f.sql.prepare('UPDATE users SET daily_render_limit=20 WHERE id=?').run('alice');
  assert.equal((await f.palim.account('alice')).limits.renders, 20);
  assert.equal((await f.palim.account('bob')).limits.renders, 5);
  const created = await f.palim.create('alice', simpleBook);
  assert.equal(created.generated, true);
  assert.equal(f.sent.length, 0);
  const results = await Promise.allSettled(
    Array.from({ length: 20 }, () => f.store.admit('alice', 'render')),
  );
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 14);
  await assert.rejects(f.palim.create('alice', simpleBook), /daily book creation limit/);
  for (let i = 0; i < 5; i++) await f.store.admit('bob', 'render');
  await assert.rejects(f.store.admit('bob', 'render'), /daily book creation limit/);
  await f.store.upsertUser('third', 'Third');
  // Shared render admission keeps its own cap, regardless of an account's allowance.
  const insert = f.sql.prepare('INSERT INTO operations(id,owner,kind,created_at) VALUES(?,?,?,?)');
  for (let i = 25; i < LIMITS.globalRenderDaily; i++)
    insert.run(`shared-${i}`, 'bob', 'render', NOW);
  await assert.rejects(f.store.admit('third', 'render'), /daily book creation limit/);
  assert.equal(
    f.sql.prepare("SELECT COUNT(*) n FROM operations WHERE kind='render'").get()!.n,
    LIMITS.globalRenderDaily,
  );
});
test('send quota stops a sixth distinct send even in a race', async () => {
  const f = await fixture();
  f.sql.prepare('UPDATE users SET daily_send_limit=5 WHERE id=?').run('alice');
  const files = [];
  for (let i = 0; i < 6; i++) {
    const bytes = new TextEncoder().encode(new TextDecoder().decode(pdf()) + i);
    files.push(await f.palim.upload('alice', bytes, `${i}.pdf`));
  }
  const outcomes = await Promise.allSettled(files.map((a) => f.palim.send('alice', a.artifactId)));
  assert.equal(outcomes.filter((r) => r.status === 'fulfilled').length, 5);
  assert.equal(f.sent.length, 5);
});
test('expired files are inaccessible before cleanup and removed by cleanup', async () => {
  const f = await fixture();
  const a = await f.palim.create('alice', simpleBook);
  assert.equal(f.objects.size, 4);
  f.setTime(NOW + 86401);
  await assert.rejects(f.store.artifact('alice', a.artifactId), /expired/);
  await f.palim.cleanup();
  assert.equal(f.objects.size, 0);
});
test('delete removes source, preview and original without removing delivery evidence', async () => {
  const f = await fixture();
  const a = await f.palim.create('alice', simpleBook);
  const r = await f.palim.send('alice', a.artifactId);
  await f.palim.remove('alice', a.artifactId);
  assert.equal(f.objects.size, 0);
  assert.equal((await f.store.delivery('alice', r.deliveryId)).state, 'submitted');
});
test('mail filenames cannot inject headers', async () => {
  const bytes = pdf();
  const payload = await prepareEmail({
    bytes,
    expectedHash: await sha256(bytes),
    type: 'application/pdf',
    filename: 'a\r\nBcc:evil@example.com.pdf',
    from: 'reader@example.com',
    to: 'alice@kindle.com',
    receiptId: 'test',
  });
  assert.doesNotMatch(payload.attachments[0]!.filename, /[\r\n]/);
  assert.equal(payload.to, 'alice@kindle.com');
});
test('host file import refuses unsafe URLs without fetching', async () => {
  const f = await fixture();
  for (const url of [
    'http://files.example/a',
    'https://files.example:8443/a',
    'https://user:pass@files.example/a',
    'http://127.0.0.1/a',
  ])
    await assert.rejects(
      f.palim.importHostFile('alice', { download_url: url, filename: 'a.epub' }),
      /public HTTPS/,
    );
});
test('stale in-flight records are reported unknown, never assumed failed', async () => {
  const f = await fixture();
  const a = await f.palim.upload('alice', pdf(), 'a.pdf');
  const r = await f.palim.send('alice', a.artifactId);
  f.sql.prepare("UPDATE deliveries SET state='submitting' WHERE id=?").run(r.deliveryId);
  f.setTime(NOW + 121);
  assert.equal((await f.store.delivery('alice', r.deliveryId)).state, 'unknown');
  await f.palim.send('alice', a.artifactId);
  assert.equal(f.sent.length, 1);
});
test('host-file download is denied before network work when upload allowance is spent', async () => {
  const f = await fixture();
  for (let i = 0; i < LIMITS.uploads; i++) await f.store.admit('alice', 'upload');
  await assert.rejects(
    f.palim.importHostFile('alice', {
      download_url: 'https://files.example/approved.epub',
      filename: 'approved.epub',
    }),
    /daily upload limit.*after midnight UTC/,
  );
});

test('host imports refuse redirects, oversized bodies and non-documents without saving or sending', async (t) => {
  for (const response of [
    () => new Response(null, { status: 302, headers: { Location: 'http://127.0.0.1/private' } }),
    () => new Response('small', { headers: { 'Content-Length': String(LIMITS.upload + 1) } }),
    () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(LIMITS.upload + 1));
            controller.close();
          },
        }),
      ),
    () => new Response('<html>Not a book</html>'),
  ]) {
    const f = await fixture();
    t.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
      assert.equal(init?.redirect, 'manual');
      assert.equal(init?.credentials, 'omit');
      assert.equal(init?.referrerPolicy, 'no-referrer');
      assert.ok(init?.signal);
      return response();
    });
    await assert.rejects(
      f.palim.importHostFile('alice', {
        download_url: 'https://any-provider.example/book',
        filename: 'book.epub',
      }),
    );
    assert.equal(f.sql.prepare('SELECT count(*) AS n FROM artifacts').get()!.n, 0);
    assert.equal(f.sent.length, 0);
  }
});

test('disabled accounts cannot fetch public host files', async (t) => {
  const f = await fixture();
  f.sql.prepare('UPDATE users SET disabled=1 WHERE id=?').run('alice');
  t.mock.method(globalThis, 'fetch', async () => {
    assert.fail('disabled account fetched');
  });
  await assert.rejects(
    f.palim.importHostFile('alice', {
      download_url: 'https://any-provider.example/book',
      filename: 'book.epub',
    }),
  );
});

test('account deletion removes objects, rows and access without touching other accounts', async () => {
  const f = await fixture();
  await f.palim.upload('alice', pdf(), 'Manual.pdf');
  const second = await f.palim.upload('alice', pdf(), 'Expired.pdf');
  await f.palim.upload('bob', pdf(), 'Other.pdf');
  // Expiry must not shield an object from deletion: every row the account ever made goes.
  f.sql.prepare('UPDATE artifacts SET expires_at=? WHERE id=?').run(NOW - 10, second.artifactId);
  f.sql
    .prepare(
      'INSERT INTO auth_users(id,name,email,"emailVerified","createdAt","updatedAt") VALUES(?,?,?,0,?,?)',
    )
    .run('alice', 'Alice', 'alice@example.com', NOW * 1000, NOW * 1000);
  for (const prefix of ['sign-in-otp-', 'email-otp-sign-in-'])
    f.sql
      .prepare(
        'INSERT INTO auth_verifications(id,identifier,value,"expiresAt","createdAt","updatedAt") VALUES(?,?,?,?,?,?)',
      )
      .run(
        crypto.randomUUID(),
        `${prefix}alice@example.com`,
        'v',
        NOW * 1000,
        NOW * 1000,
        NOW * 1000,
      );

  await f.palim.deleteAccount('alice');

  assert.equal(
    [...f.objects.keys()].filter((key) => key.startsWith('alice/')).length,
    0,
    'every object part removed, including the expired file',
  );
  assert.ok([...f.objects.keys()].some((key) => key.startsWith('bob/')));
  for (const [table, column] of [
    ['users', 'id'],
    ['auth_users', 'id'],
    ['artifacts', 'owner'],
  ] as const)
    assert.equal(
      f.sql.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column}=?`).get('alice')!.n,
      0,
      `${table} row removed`,
    );
  assert.equal(
    f.sql
      .prepare('SELECT COUNT(*) AS n FROM auth_verifications WHERE identifier LIKE ?')
      .get('%alice@example.com')!.n,
    0,
  );
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM users WHERE id=?').get('bob')!.n, 1);
  await assert.rejects(f.palim.account('alice'), /Sign in/);
});

test('uploading a sent file again shows its first send and sends nothing new', async () => {
  const f = await fixture();
  await f.palim.saveDestination('alice', 'alice@kindle.com', 'Alice');
  const first = await f.palim.upload('alice', pdf(), 'Manual.pdf');
  await f.palim.send('alice', first.artifactId);
  const second = await f.palim.upload('alice', pdf(), 'Manual.pdf');
  const receipt = await f.palim.send('alice', second.artifactId);
  assert.equal(receipt.alreadyRequested, true);
  assert.equal(f.sent.length, 1);
  const shelf = (await f.palim.account('alice')).artifacts;
  assert.deepEqual(
    shelf.map((a) => a.sendState),
    ['submitted', 'submitted'],
  );
});
test('Shelf lists every live file, however many the daily limits allow', async () => {
  const f = await fixture();
  const a = await f.palim.upload('alice', pdf(), 'First.pdf');
  const copy = f.sql.prepare(
    `INSERT INTO artifacts SELECT ?,owner,kind,filename,type,sha256,bytes,?,generated,created_at+1,expires_at
     FROM artifacts WHERE id=?`,
  );
  for (let i = 0; i < 60; i++) copy.run(crypto.randomUUID(), `alice/${i}`, a.artifactId);
  const listed = await f.store.artifacts('alice');
  assert.equal(listed.length, 61);
  assert.ok(listed.some((x) => x.id === a.artifactId));
});
test('a PDF with stray bytes before its header is still a PDF', async () => {
  const f = await fixture();
  const bytes = new TextEncoder().encode('\n\n' + new TextDecoder().decode(pdf()));
  assert.equal((await f.palim.upload('alice', bytes, 'Odd.pdf')).mimeType, 'application/pdf');
  await assert.rejects(
    f.palim.upload('alice', new TextEncoder().encode('just some words here'), 'Notes.pdf'),
    /isn’t an EPUB or PDF/,
  );
});
