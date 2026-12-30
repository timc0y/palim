import { loginEmail } from '../src/login-email.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { authRoute, session } from '../src/auth.js';
import { authentication } from '../src/login.js';
import { Store } from '../src/store.js';
import { LIMITS } from '../src/schema.js';
import { fixture, simpleBook, NOW } from './helpers.js';
const req = (path: string, value: unknown, cookie = '') =>
  new Request('https://palim.example' + path, {
    method: 'POST',
    headers: {
      Origin: 'https://palim.example',
      'Content-Type': 'application/json',
      'CF-Connecting-IP': '192.0.2.50',
      Cookie: cookie,
    },
    body: JSON.stringify(value),
  });
const send = (email = 'new@example.invalid') =>
  req('/auth/email-otp/send-verification-otp', { email, type: 'sign-in' });
const code = (text: string) => /^(\d{6})$/m.exec(text)![1]!;
test('Better Auth encrypts codes, sets secure host-only session, consumes code and revokes logout', async () => {
  const f = await fixture();
  assert.equal((await authRoute(send(), f.env))?.status, 200);
  const otp = code(f.sent[0]!.text);
  assert.ok(
    !String(f.sql.prepare('SELECT value FROM auth_verifications').get()!.value).includes(otp),
  );
  const response = (await authRoute(
    req('/auth/sign-in/email-otp', { email: 'new@example.invalid', otp }),
    f.env,
  ))!;
  assert.equal(response.status, 200);
  const header = response.headers.getSetCookie().find((c) => c.startsWith('__Host-palim='))!;
  for (const attr of ['Secure', 'HttpOnly', 'SameSite=Lax', 'Path=/'])
    assert.ok(header.includes(attr));
  assert.ok(!/Domain=/i.test(header));
  const cookie = header.split(';')[0]!;
  assert.ok(await session(new Request(f.env.ORIGIN, { headers: { Cookie: cookie } }), f.env));
  assert.equal(
    (await authRoute(req('/auth/sign-in/email-otp', { email: 'new@example.invalid', otp }), f.env))
      ?.ok,
    false,
  );
  assert.equal((await authRoute(req('/auth/logout', {}, cookie), f.env))?.status, 303);
  assert.equal(
    await session(new Request(f.env.ORIGIN, { headers: { Cookie: cookie } }), f.env),
    null,
  );
});
test('throttled resend preserves old code without using another mail slot', async () => {
  const f = await fixture();
  await authRoute(send(), f.env);
  const before = f.sql.prepare('SELECT value FROM auth_verifications').get()!.value;
  await authRoute(send(), f.env);
  assert.equal(f.sent.length, 1);
  assert.equal(f.sql.prepare('SELECT value FROM auth_verifications').get()!.value, before);
  assert.equal(f.sql.prepare('SELECT count(*) n FROM mail_attempts').get()!.n, 1);
  assert.equal(
    (
      await authRoute(
        req('/auth/sign-in/email-otp', {
          email: 'new@example.invalid',
          otp: code(f.sent[0]!.text),
        }),
        f.env,
      )
    )?.status,
    200,
  );
});
test('auth fails closed for missing secret, foreign origin, unused endpoints and non sign-in purposes', async () => {
  const f = await fixture();
  assert.throws(() => authentication({ ...f.env, AUTH_SECRET: '' }), /authentication secret/);
  await assert.rejects(
    authRoute(
      new Request(send(), {
        headers: { Origin: 'https://evil.invalid', 'Content-Type': 'application/json' },
      }),
      f.env,
    ),
    /Palim site/,
  );
  for (const path of [
    '/auth/email-otp/request-password-reset',
    '/auth/email-otp/change-email',
    '/auth/email-otp/check-verification-otp',
    '/auth/get-session',
  ])
    await assert.rejects(authRoute(req(path, {}), f.env), /No such/);
  await assert.rejects(
    authRoute(
      req('/auth/email-otp/send-verification-otp', {
        email: 'new@example.invalid',
        type: 'forget-password',
      }),
      f.env,
    ),
    /valid inbox/,
  );
  assert.equal(f.sent.length, 0);
});
test('expired, exhausted and concurrently redeemed OTPs issue no extra sessions', async () => {
  for (const mode of ['expired', 'exhausted', 'concurrent']) {
    const f = await fixture();
    await authRoute(send(), f.env);
    const otp = code(f.sent[0]!.text);
    if (mode === 'expired')
      f.sql.prepare('UPDATE auth_verifications SET expiresAt=?').run(Date.now() - 1000);
    if (mode === 'exhausted')
      for (let i = 0; i < 3; i++)
        assert.equal(
          (
            await authRoute(
              req('/auth/sign-in/email-otp', {
                email: 'new@example.invalid',
                otp: otp === '000000' ? '111111' : '000000',
              }),
              f.env,
            )
          )?.ok,
          false,
        );
    const result = await Promise.all([
      authRoute(req('/auth/sign-in/email-otp', { email: 'new@example.invalid', otp }), f.env),
      authRoute(req('/auth/sign-in/email-otp', { email: 'new@example.invalid', otp }), f.env),
    ]);
    assert.equal(result.filter((r) => r?.ok).length, mode === 'concurrent' ? 1 : 0);
  }
});
test('disabled identity loses access through its existing session', async () => {
  const f = await fixture();
  const cookie = await f.session();
  f.sql.prepare("UPDATE users SET disabled=1 WHERE id='alice'").run();
  await assert.rejects(
    session(new Request(f.env.ORIGIN, { headers: { Cookie: cookie } }), f.env),
    /Sign in/,
  );
});
test('saved readers are private and prior delivery intent stays frozen after default change or removal', async () => {
  const f = await fixture(),
    alice = (await f.store.destinations('alice'))[0]!,
    bob = (await f.store.destinations('bob'))[0]!;
  assert.deepEqual(
    (await f.palim.account('alice')).destinations.map((d) => d.email),
    ['alice@kindle.com'],
  );
  for (const op of [
    () => f.store.setDefaultDestination('alice', bob.id),
    () => f.store.removeDestination('alice', bob.id),
  ])
    await assert.rejects(op(), /saved Kindle addresses/);
  const a = await f.palim.create('alice', simpleBook);
  await assert.rejects(
    f.palim.send('alice', a.artifactId, undefined, bob.id),
    /saved Kindle addresses/,
  );
  const first = await f.palim.send('alice', a.artifactId);
  assert.equal(first.destinationId, alice.id);
  const second = crypto.randomUUID();
  f.sql
    .prepare('INSERT INTO reader_destinations(id,owner,label,email,confirmed_at) VALUES(?,?,?,?,?)')
    .run(second, 'alice', 'Other Kindle', 'other@kindle.com', NOW);
  await f.store.setDefaultDestination('alice', second);
  assert.equal((await f.palim.send('alice', a.artifactId)).deliveryId, first.deliveryId);
  await f.store.removeDestination('alice', alice.id);
  assert.equal((await f.palim.send('alice', a.artifactId)).deliveryId, first.deliveryId);
  assert.equal(f.sent.length, 1);
  assert.equal(f.sent[0]!.to, 'alice@kindle.com');
  assert.equal(
    (await f.palim.send('alice', a.artifactId, undefined, second)).destinationId,
    second,
  );
  assert.equal(f.sent[1]!.to, 'other@kindle.com');
});
test('registration and delivery pauses preserve returning access and existing receipts', async () => {
  const f = await fixture();
  await f.session('alice');
  f.sql.exec('UPDATE mail_attempts SET created_at=created_at-61');
  f.env.PAUSE_REGISTRATION = 'true';
  const unknown = await authRoute(send(), f.env);
  const existing = await authRoute(send('alice@example.invalid'), f.env);
  assert.deepEqual(await unknown?.json(), await existing?.json());
  assert.equal(f.sent.length, 1);
  const book = await f.palim.create('alice', simpleBook);
  const first = await f.palim.send('alice', book.artifactId);
  f.env.PAUSE_DELIVERY = 'true';
  assert.equal((await f.palim.send('alice', book.artifactId)).deliveryId, first.deliveryId);
  await assert.rejects(f.palim.send('alice', book.artifactId, first.deliveryId), /paused/);
  assert.equal(f.sent.length, 2);
});
test('shared ledger protects the last returning login slot from new users and documents', async () => {
  const f = await fixture(),
    now = Math.floor(Date.now() / 1000);
  f.setTime(now);
  f.sql
    .prepare(
      "INSERT INTO auth_users(id,name,email,emailVerified,createdAt,updatedAt) VALUES('returning','User','return@example.invalid',1,?,?)",
    )
    .run(now * 1000, now * 1000);
  for (let i = 0; i < LIMITS.globalDaily - 1; i++)
    f.sql
      .prepare(
        "INSERT INTO mail_attempts(id,purpose,recipient_hash,created_at) VALUES(?,?,'hash',?)",
      )
      .run('used-' + i, i < LIMITS.loginDaily - 1 ? 'login' : 'document', now);
  const a = await f.palim.create('alice', simpleBook);
  const limited = await authRoute(send(), f.env);
  assert.equal(((await limited?.json()) as { returningOnly: boolean }).returningOnly, true);
  assert.equal(f.sent.length, 0);
  const result = await Promise.allSettled([
    new Store(f.env.DB).claimLogin('login-hash', 'return@example.invalid', 'network', false),
    f.palim.send('alice', a.artifactId),
  ]);
  assert.equal(f.sql.prepare('SELECT count(*) n FROM mail_attempts').get()!.n, LIMITS.globalDaily);
  assert.ok(result[0].status === 'fulfilled' && result[0].value.id);
  assert.equal(result[1].status, 'rejected');
  assert.equal(f.sent.length, 0);
  assert.equal((await authRoute(send(), f.env))?.status, 429);
});

test('documents use the mail sign-ins leave, and stop before the returning reserve', async () => {
  for (const [documents, logins, allowed] of [
    [LIMITS.documentDaily - 1, 0, true],
    [LIMITS.documentDaily, 0, false],
    [LIMITS.openDaily - LIMITS.publicLoginDaily - 1, LIMITS.publicLoginDaily, true],
    [LIMITS.openDaily - LIMITS.publicLoginDaily, LIMITS.publicLoginDaily, false],
  ] as const) {
    const f = await fixture();
    const a = await f.palim.create('alice', simpleBook);
    const fill = f.sql.prepare(
      "INSERT INTO mail_attempts(id,purpose,recipient_hash,created_at) VALUES(?,?,'hash',?)",
    );
    for (let i = 0; i < documents + logins; i++)
      fill.run('used-' + i, i < documents ? 'document' : 'login', NOW);
    const sent = f.palim.send('alice', a.artifactId);
    if (allowed) await sent;
    else await assert.rejects(sent);
    assert.equal(f.sent.length, Number(allowed));
  }
});
test('new sign-ins stop before the mail kept for people signing back in', async () => {
  const f = await fixture();
  f.sql
    .prepare(
      "INSERT INTO auth_users(id,name,email,emailVerified,createdAt,updatedAt) VALUES('returning','User','return@example.invalid',1,?,?)",
    )
    .run(NOW * 1000, NOW * 1000);
  const fill = f.sql.prepare(
    "INSERT INTO mail_attempts(id,purpose,recipient_hash,created_at) VALUES(?,?,'hash',?)",
  );
  for (let i = 0; i < LIMITS.openDaily; i++)
    fill.run('used-' + i, i < LIMITS.documentDaily ? 'document' : 'login', NOW);
  const fresh = await f.store.claimLogin('new-hash', 'new@example.invalid', 'network', false);
  assert.deepEqual(fresh, { id: null, mode: 'returning' });
  const known = await f.store.claimLogin('old-hash', 'return@example.invalid', 'network', false);
  assert.ok(known.id);
});

test('browser explicit recipient and MCP default share one original receipt even when concurrent', async () => {
  for (const explicitFirst of [true, false]) {
    const f = await fixture();
    const a = await f.palim.create('alice', simpleBook),
      id = (await f.store.destinations('alice'))[0]!.id;
    const requests = explicitFirst ? [id, undefined] : [undefined, id];
    const receipts = await Promise.all(
      requests.map((d) => f.palim.send('alice', a.artifactId, undefined, d)),
    );
    assert.equal(receipts[0]!.deliveryId, receipts[1]!.deliveryId);
    assert.equal(f.sent.length, 1);
    const other = crypto.randomUUID();
    f.sql
      .prepare(
        'INSERT INTO reader_destinations(id,owner,label,email,confirmed_at) VALUES(?,?,?,?,?)',
      )
      .run(other, 'alice', 'Other reader', 'other@kindle.com', NOW);
    await f.store.setDefaultDestination('alice', other);
    assert.equal((await f.palim.send('alice', a.artifactId)).deliveryId, receipts[0]!.deliveryId);
    assert.equal(f.sent.length, 1);
  }
});

test('login email provider failure returns 503 and throttled resend reports no new code', async () => {
  const f = await fixture();
  const failingEnv = {
    ...f.env,
    EMAIL: {
      async send() {
        throw new Error('provider down');
      },
    },
  };
  const failed = await authRoute(send('outage@example.invalid'), failingEnv);
  assert.equal(failed?.status, 503);
  const body = (await failed?.json()) as { code: string; message: string };
  assert.equal(body.code, 'LOGIN_EMAIL');
  assert.match(body.message, /could not be sent/);
  const throttled = await authRoute(send('outage@example.invalid'), failingEnv);
  assert.equal(throttled?.status, 200);
  assert.equal(((await throttled?.json()) as { limited: boolean }).limited, true);
});

test('DELETE /api/account removes private data, revokes grants, clears cookie and preserves mail_attempts', async () => {
  const { appFetch } = await import('../src/routes.js');
  const f = await fixture();
  const cookie = await f.session('alice');
  await f.palim.create('alice', simpleBook);
  const created = await appFetch(
    new Request(`${f.env.ORIGIN}/api/books`, {
      method: 'POST',
      headers: { Cookie: cookie, Origin: f.env.ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify(simpleBook),
    }),
    f.env,
  );
  assert.equal(created.status, 201);
  const { artifactId } = (await created.json()) as { artifactId: string };
  await f.palim.send('alice', artifactId);
  const revoked: string[] = [];
  const oauthEnv = {
    ...f.env,
    OAUTH_PROVIDER: {
      async listUserGrants() {
        return {
          items: [
            {
              id: 'grant-1',
              clientId: 'client-1',
              userId: 'alice',
              scope: ['books:read'],
              metadata: { clientName: 'Test Agent' },
              createdAt: NOW,
            },
          ],
        };
      },
      async revokeGrant(id: string) {
        revoked.push(id);
      },
    } as unknown as typeof f.env.OAUTH_PROVIDER,
  };
  assert.ok(f.objects.size > 0);
  const deleted = await appFetch(
    new Request(`${f.env.ORIGIN}/api/account`, {
      method: 'DELETE',
      headers: { Cookie: cookie, Origin: f.env.ORIGIN },
    }),
    oauthEnv,
  );
  assert.equal(deleted.status, 200);
  assert.match(deleted.headers.get('Set-Cookie') ?? '', /__Host-palim=;.*Max-Age=0/);
  assert.deepEqual(revoked, ['grant-1']);
  assert.equal(f.objects.size, 0);
  assert.equal(f.sql.prepare("SELECT count(*) n FROM users WHERE id='alice'").get()!.n, 0);
  assert.equal(f.sql.prepare("SELECT count(*) n FROM auth_users WHERE id='alice'").get()!.n, 0);
  assert.equal(
    f.sql.prepare("SELECT count(*) n FROM reader_destinations WHERE owner='alice'").get()!.n,
    0,
  );
  assert.ok(Number(f.sql.prepare('SELECT count(*) n FROM mail_attempts').get()!.n) > 0);
  assert.equal(
    await session(new Request(f.env.ORIGIN, { headers: { Cookie: cookie } }), f.env),
    null,
  );
});

test('the sign-in email carries the code in both parts and loads nothing remote', () => {
  const { text, html } = loginEmail('482913');
  assert.match(text, /^482913$/m);
  assert.equal(html.match(/482913/g)?.length, 1);
  for (const part of [text, html]) assert.match(part, /within five minutes/);
  // No image, link, stylesheet or font: opening the message tells nobody anything.
  assert.doesNotMatch(html, /https?:|<img|<link|<a |url\(|src=/i);
  assert.ok(html.length < 30_000, 'well under the size at which mail apps cut a message short');
});

test('scheduled cleanup removes expired sign-in codes and sessions, and keeps current ones', async () => {
  const f = await fixture();
  const signIn = async (email: string) => {
    await authRoute(send(email), f.env);
    await authRoute(
      req('/auth/sign-in/email-otp', { email, otp: code(f.sent.at(-1)!.text) }),
      f.env,
    );
  };
  const count = (table: string) =>
    Number(f.sql.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()!.n);
  await signIn('new@example.invalid');
  await authRoute(send('waiting@example.invalid'), f.env);
  // Dates as Better Auth itself wrote them.
  const { expiresAt } = f.sql.prepare('SELECT expiresAt FROM auth_sessions').get()!;
  assert.equal(typeof expiresAt, 'string');
  assert.deepEqual([count('auth_sessions'), count('auth_verifications')], [1, 1]);
  const at = (milliseconds: number) => new Store(f.env.DB, () => Math.floor(milliseconds / 1000));
  await at(Date.now()).sweep();
  assert.deepEqual([count('auth_sessions'), count('auth_verifications')], [1, 1]);
  await at(Date.now() + 10 * 60_000).sweep();
  assert.deepEqual([count('auth_sessions'), count('auth_verifications')], [1, 0]);
  await at(Date.now() + 8 * 86_400_000).sweep();
  assert.equal(count('auth_sessions'), 0);
});
