import { PalimError } from './errors.js';
import { hex } from './bytes.js';
import { LIMITS } from './schema.js';
import type { Artifact, Delivery, User, Destination } from './types.js';

const USER_QUERY = 'SELECT * FROM users WHERE id=? AND disabled=0';

const utcDay = (now: number) => Math.floor(now / 86400) * 86400;
function mailPeriod(now: number) {
  const date = new Date(now * 1000);
  return {
    floor: utcDay(now),
    month: Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) / 1000,
  };
}

const MAIL_USAGE = `SELECT COUNT(*) AS monthly, COUNT(*) FILTER(WHERE created_at>=?) AS daily,
      COUNT(*) FILTER(WHERE purpose='login') AS codesMonth,
      COUNT(*) FILTER(WHERE purpose='login' AND created_at>=?) AS codesDay
      FROM mail_attempts WHERE created_at>=?`;
interface MailUsage {
  daily: number;
  monthly: number;
  codesDay: number;
  codesMonth: number;
}
export function loginMode(usage: MailUsage, paused: boolean) {
  if (
    usage.daily >= LIMITS.globalDaily ||
    usage.monthly >= LIMITS.globalMonthly ||
    usage.codesDay >= LIMITS.loginDaily ||
    usage.codesMonth >= LIMITS.loginMonthly
  )
    return 'full';
  if (
    paused ||
    usage.daily >= LIMITS.openDaily ||
    usage.monthly >= LIMITS.openMonthly ||
    usage.codesDay >= LIMITS.publicLoginDaily ||
    usage.codesMonth >= LIMITS.publicLoginMonthly
  )
    return 'returning';
  return 'open';
}
export class Store {
  constructor(
    readonly db: D1Database,
    readonly now: () => number = () => Math.floor(Date.now() / 1000),
  ) {}
  async user(id: string): Promise<User> {
    let user = await this.db.prepare(USER_QUERY).bind(id).first<User>();
    if (!user) throw new PalimError('SIGN_IN_REQUIRED', 'Sign in to Palim to continue.', 401);
    if (!user.sender_alias) {
      const alias = hex(crypto.getRandomValues(new Uint8Array(16)));
      await this.db
        .prepare(
          'UPDATE users SET sender_alias=? WHERE id=? AND disabled=0 AND sender_alias IS NULL',
        )
        .bind(alias, id)
        .run();
      user = await this.db.prepare(USER_QUERY).bind(id).first<User>();
      if (!user?.sender_alias)
        throw new PalimError(
          'SENDER_UNAVAILABLE',
          'Your Palim address could not be set up. Nothing was sent.',
          503,
        );
    }
    return user;
  }
  async upsertUser(id: string, name: string): Promise<User> {
    await this.db
      .prepare(
        'INSERT INTO users(id,name,created_at) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET name = excluded.name',
      )
      .bind(id, name, this.now())
      .run();
    return this.user(id);
  }
  /** Counts one operation against the day. An ID that has been counted before is refused. */
  async admit(
    owner: string,
    kind: 'render' | 'upload' | 'check',
    id: string = crypto.randomUUID(),
  ): Promise<void> {
    const { name, account, global } = {
      // An account's own creation limit is on its row.
      render: { name: 'book creation', account: 0, global: LIMITS.globalRenderDaily },
      upload: { name: 'upload', account: LIMITS.uploads, global: LIMITS.globalUploadDaily },
      check: { name: 'book check', account: LIMITS.checks, global: LIMITS.globalCheckDaily },
    }[kind];
    const now = this.now();
    const floor = utcDay(now);
    const row = await this.db
      .prepare(
        `INSERT INTO operations(id,owner,kind,created_at)
      SELECT ?,id,?,? FROM users WHERE id=? AND disabled=0
      AND (SELECT COUNT(*) FROM operations WHERE owner=? AND kind=? AND created_at>=?) < CASE WHEN ?='render' THEN daily_render_limit ELSE ? END
      AND (SELECT COUNT(*) FROM operations WHERE kind=? AND created_at>=?) < ? ON CONFLICT(id) DO NOTHING RETURNING id`,
      )
      .bind(id, kind, now, owner, owner, kind, floor, kind, account, kind, floor, global)
      .first();
    if (!row && (await this.db.prepare('SELECT 1 FROM operations WHERE id=?').bind(id).first()))
      throw new PalimError(
        'LINK_USED',
        'This upload link has already been used. Ask for a new one.',
        409,
      );
    if (!row)
      throw new PalimError(
        'DAILY_LIMIT',
        `The daily ${name} limit has been reached. Try again after midnight UTC. Files already on Shelf remain available until they expire.`,
        429,
      );
  }
  async putArtifact(a: Artifact): Promise<void> {
    await this.db
      .prepare(
        'INSERT INTO artifacts(id,owner,kind,filename,type,sha256,bytes,object_key,generated,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
      )
      .bind(
        a.id,
        a.owner,
        a.kind,
        a.filename,
        a.type,
        a.sha256,
        a.bytes,
        a.object_key,
        a.generated,
        a.created_at,
        a.expires_at,
      )
      .run();
  }
  async artifact(owner: string, id: string): Promise<Artifact> {
    const a = await this.db
      .prepare('SELECT * FROM artifacts WHERE id=? AND owner=? AND expires_at>?')
      .bind(id, owner, this.now())
      .first<Artifact>();
    if (!a)
      throw new PalimError(
        'ARTIFACT_NOT_FOUND',
        'The file is unavailable, expired or belongs to another account.',
        404,
      );
    return a;
  }
  async artifacts(owner: string): Promise<Artifact[]> {
    return (
      await this.db
        .prepare('SELECT * FROM artifacts WHERE owner=? AND expires_at>? ORDER BY created_at DESC')
        .bind(owner, this.now())
        .all<Artifact>()
    ).results;
  }
  async delivery(owner: string, id: string): Promise<Delivery> {
    const r = await this.db
      .prepare('SELECT * FROM deliveries WHERE owner=? AND id=?')
      .bind(owner, id)
      .first<Delivery>();
    if (!r)
      throw new PalimError(
        'DELIVERY_NOT_FOUND',
        'No accessible delivery has that identifier.',
        404,
      );
    return { ...r, state: this.settledState(r.state, r.updated_at) };
  }
  // A lost worker cannot finish its record. Never turn that ambiguity into another send.
  private settledState(state: Delivery['state'], updatedAt: number): Delivery['state'] {
    return state === 'submitting' && updatedAt < this.now() - 120 ? 'unknown' : state;
  }
  // The latest send of each file by its content, so a second upload shows the first one’s send.
  async lastSends(owner: string) {
    const rows = (
      await this.db
        .prepare(
          `SELECT sha256, state, updated_at, MAX(created_at) AS sent_at FROM deliveries
           WHERE owner=? AND purpose='document' GROUP BY sha256`,
        )
        .bind(owner)
        .all<{ sha256: string; state: Delivery['state']; updated_at: number; sent_at: number }>()
    ).results;
    return new Map(
      rows.map((row) => [
        row.sha256,
        {
          sendState: this.settledState(row.state, row.updated_at),
          sentAt: new Date(row.sent_at * 1000).toISOString(),
        },
      ]),
    );
  }
  // The end of a chain of deliberate copies, so a further copy never lands on an older one.
  async latestCopy(owner: string, id: string): Promise<string> {
    const row = await this.db
      .prepare(
        `WITH RECURSIVE copies(id, depth) AS (
           SELECT id, 0 FROM deliveries WHERE owner=? AND id=?
           UNION ALL
           SELECT d.id, depth+1 FROM deliveries d JOIN copies ON d.resend_of=copies.id AND d.owner=?
         ) SELECT id FROM copies ORDER BY depth DESC LIMIT 1`,
      )
      .bind(owner, id, owner)
      .first<{ id: string }>();
    return row?.id ?? id;
  }
  async deliveryByKey(owner: string, key: string): Promise<Delivery | null> {
    return this.db
      .prepare('SELECT * FROM deliveries WHERE owner=? AND send_key=?')
      .bind(owner, key)
      .first<Delivery>();
  }
  async defaultIntent(owner: string, key: string): Promise<Delivery | null> {
    return this.db
      .prepare('SELECT * FROM deliveries WHERE owner=? AND default_intent_key=?')
      .bind(owner, key)
      .first<Delivery>();
  }
  async bindDefaultIntent(owner: string, id: string, key: string): Promise<Delivery> {
    await this.db
      .prepare(
        'UPDATE OR IGNORE deliveries SET default_intent_key=? WHERE owner=? AND id=? AND default_intent_key IS NULL',
      )
      .bind(key, owner, id)
      .run();
    const row = await this.defaultIntent(owner, key);
    if (!row)
      throw new PalimError(
        'DELIVERY_IN_PROGRESS',
        'Retry the original request to obtain its receipt.',
        409,
      );
    return row;
  }
  async reserveDelivery(
    r: Omit<Delivery, 'created_at' | 'updated_at'>,
    senderAlias: string,
  ): Promise<boolean> {
    const now = this.now();
    const { floor, month } = mailPeriod(now);
    const result = await this.db.batch([
      this.db
        .prepare(
          `INSERT INTO deliveries(id,owner,send_key,purpose,artifact_id,sha256,destination_hash,destination_mask,destination_id,default_intent_key,state,resend_of,created_at,updated_at,sender)
        SELECT ?,id,?,'document',?,?,?,?,?,?,'submitting',?,?,?,? FROM users WHERE id=? AND disabled=0 AND sender_alias=?
        AND EXISTS(SELECT 1 FROM reader_destinations WHERE owner=? AND id=?)
        AND (SELECT COUNT(*) FROM deliveries WHERE owner=? AND created_at>=?) < daily_send_limit
        AND (SELECT COUNT(*) FROM mail_attempts WHERE created_at>=?) < ?
        AND (SELECT COUNT(*) FROM mail_attempts WHERE created_at>=?) < ?
        AND (SELECT COUNT(*) FROM mail_attempts WHERE purpose='document' AND created_at>=?) < ?
        AND (SELECT COUNT(*) FROM mail_attempts WHERE purpose='document' AND created_at>=?) < ?
        ON CONFLICT DO NOTHING`,
        )
        .bind(
          r.id,
          r.send_key,
          r.artifact_id,
          r.sha256,
          r.destination_hash,
          r.destination_mask,
          r.destination_id ?? null,
          r.default_intent_key ?? null,
          r.resend_of,
          now,
          now,
          r.sender ?? null,
          r.owner,
          senderAlias,
          r.owner,
          r.destination_id ?? null,
          r.owner,
          floor,
          floor,
          LIMITS.openDaily,
          month,
          LIMITS.openMonthly,
          floor,
          LIMITS.documentDaily,
          month,
          LIMITS.documentMonthly,
        ),
      this.db
        .prepare(
          `INSERT INTO mail_attempts(id,purpose,owner,recipient_hash,created_at)
        SELECT id,purpose,owner,destination_hash,created_at FROM deliveries WHERE id=? ON CONFLICT(id) DO NOTHING`,
        )
        .bind(r.id),
    ]);
    return (result[0]?.meta.changes ?? 0) > 0;
  }
  private mailSnapshot({ floor, month }: ReturnType<typeof mailPeriod>) {
    return this.db.prepare(MAIL_USAGE).bind(floor, floor, month);
  }
  async capacity() {
    return (await this.mailSnapshot(mailPeriod(this.now())).first<MailUsage>())!;
  }
  // The capacity snapshot and reservation execute in one D1 transaction.
  async claimLogin(recipientHash: string, email: string, network: string, paused: boolean) {
    const now = this.now();
    const period = mailPeriod(now);
    const { floor, month } = period;
    const id = crypto.randomUUID();
    const [snapshot, claim] = await this.db.batch([
      this.mailSnapshot(period),
      this.db
        .prepare(
          `INSERT INTO mail_attempts(id,purpose,owner,recipient_hash,created_at)
        SELECT ?,'login',?,?,? FROM (${MAIL_USAGE}) WHERE daily<? AND monthly<? AND codesDay<? AND codesMonth<?
        AND ((?=0 AND daily<? AND monthly<? AND codesDay<? AND codesMonth<?) OR EXISTS(SELECT 1 FROM auth_users WHERE email=?))
        AND (SELECT COUNT(*) FROM mail_attempts WHERE purpose='login' AND owner=? AND created_at>=?)<16
        AND (SELECT COUNT(*) FROM mail_attempts WHERE purpose='login' AND recipient_hash=? AND created_at>=?)<5
        AND NOT EXISTS(SELECT 1 FROM mail_attempts WHERE purpose='login' AND recipient_hash=? AND created_at>?)`,
        )
        .bind(
          id,
          network,
          recipientHash,
          now,
          floor,
          floor,
          month,
          LIMITS.globalDaily,
          LIMITS.globalMonthly,
          LIMITS.loginDaily,
          LIMITS.loginMonthly,
          Number(paused),
          LIMITS.openDaily,
          LIMITS.openMonthly,
          LIMITS.publicLoginDaily,
          LIMITS.publicLoginMonthly,
          email,
          network,
          floor,
          recipientHash,
          floor,
          recipientHash,
          now - LIMITS.loginResendSeconds,
        ),
    ]);
    const usage = snapshot!.results[0] as unknown as MailUsage;
    return { id: claim!.meta.changes ? id : null, mode: loginMode(usage, paused) };
  }
  async saveDestination(owner: string, email: string, label: string): Promise<Destination> {
    const row = await this.db
      .prepare(
        `INSERT INTO reader_destinations(id,owner,label,email)
      SELECT ?,id,COALESCE(?,'My Kindle'),? FROM users WHERE id=? AND disabled=0
      AND ((SELECT COUNT(*) FROM reader_destinations WHERE owner=?)<5 OR EXISTS(SELECT 1 FROM reader_destinations WHERE owner=? AND email=?))
      ON CONFLICT(owner,email) DO UPDATE SET label=COALESCE(?,reader_destinations.label) RETURNING *`,
      )
      .bind(crypto.randomUUID(), label || null, email, owner, owner, owner, email, label || null)
      .first<Destination>();
    if (!row)
      throw new PalimError(
        'READER_LIMIT',
        'You can save up to five Kindle addresses. Remove one before adding another.',
        409,
      );
    await this.db
      .prepare(
        'UPDATE users SET default_destination_id=? WHERE id=? AND disabled=0 AND default_destination_id IS NULL AND EXISTS(SELECT 1 FROM reader_destinations WHERE id=? AND owner=?)',
      )
      .bind(row.id, owner, row.id, owner)
      .run();
    return row;
  }
  async destinations(owner: string): Promise<Destination[]> {
    return (
      await this.db
        .prepare(
          'SELECT id,owner,label,email FROM reader_destinations WHERE owner=? ORDER BY rowid',
        )
        .bind(owner)
        .all<Destination>()
    ).results;
  }
  async destination(owner: string, id: string): Promise<Destination> {
    const row = await this.db
      .prepare('SELECT * FROM reader_destinations WHERE owner=? AND id=?')
      .bind(owner, id)
      .first<Destination>();
    if (!row)
      throw new PalimError('READER_NOT_FOUND', 'Choose one of your saved Kindle addresses.', 404);
    return row;
  }
  async setDefaultDestination(owner: string, id: string): Promise<void> {
    // The atomic ownership test is the check that makes this race-safe; no separate preflight.
    const row = await this.db
      .prepare(
        'UPDATE users SET default_destination_id=? WHERE id=? AND disabled=0 AND EXISTS(SELECT 1 FROM reader_destinations WHERE id=? AND owner=?) RETURNING id',
      )
      .bind(id, owner, id, owner)
      .first();
    if (!row)
      throw new PalimError('READER_NOT_FOUND', 'Choose one of your saved Kindle addresses.', 404);
  }
  async removeDestination(owner: string, id: string): Promise<void> {
    await this.destination(owner, id);
    await this.db
      .prepare('DELETE FROM reader_destinations WHERE owner=? AND id=?')
      .bind(owner, id)
      .run();
  }

  async outcome(
    id: string,
    state: Delivery['state'],
    provider: string | null,
    error: string | null,
  ): Promise<void> {
    await this.db
      .prepare(
        "UPDATE deliveries SET state=?,provider_id=?,error_code=?,updated_at=? WHERE id=? AND state='submitting'",
      )
      .bind(state, provider, error, this.now(), id)
      .run();
  }
  async reconcileUser(id: string, name: string): Promise<void> {
    const existing = await this.db
      .prepare('SELECT name FROM users WHERE id=?')
      .bind(id)
      .first<{ name: string }>();
    if (existing?.name === name) return;
    await this.upsertUser(id, name);
  }
  async removeArtifact(owner: string, id: string): Promise<void> {
    await this.db.prepare('DELETE FROM artifacts WHERE owner=? AND id=?').bind(owner, id).run();
  }
  async expiredArtifacts() {
    return (
      await this.db
        .prepare('SELECT id, object_key, generated FROM artifacts WHERE expires_at<=? LIMIT 100')
        .bind(this.now())
        .all<Pick<Artifact, 'id' | 'object_key' | 'generated'>>()
    ).results;
  }
  async deleteExpiredArtifacts(ids: string[]) {
    if (!ids.length) return 0;
    const result = await this.db
      .prepare(
        'DELETE FROM artifacts WHERE expires_at<=? AND id IN (SELECT value FROM json_each(?))',
      )
      .bind(this.now(), JSON.stringify(ids))
      .run();
    return result.meta.changes;
  }
  // One scheduled sweep of expired rows across every table Palim owns.
  async sweep(): Promise<void> {
    const now = this.now();
    // Better Auth stores dates as ISO text. SQLite sorts any number before any text, so a
    // numeric cutoff would match nothing.
    const cutoff = new Date(now * 1000).toISOString();
    await this.db.batch([
      this.db.prepare('DELETE FROM auth_sessions WHERE expiresAt<=?').bind(cutoff),
      this.db.prepare('DELETE FROM auth_rate_limits WHERE lastRequest<?').bind((now - 3600) * 1000),
      this.db.prepare('DELETE FROM auth_verifications WHERE expiresAt<=?').bind(cutoff),
      this.db
        .prepare('DELETE FROM mail_attempts WHERE created_at<?')
        .bind(now - LIMITS.receiptRetention),
      this.db
        .prepare('DELETE FROM operations WHERE created_at<?')
        .bind(now - LIMITS.operationsRetention),
      this.db
        .prepare('DELETE FROM deliveries WHERE created_at<?')
        .bind(now - LIMITS.receiptRetention),
    ]);
  }
  // Account deletion must remove every object, including already-expired rows.
  async accountArtifactKeys(owner: string) {
    return (
      await this.db
        .prepare('SELECT object_key, generated FROM artifacts WHERE owner=?')
        .bind(owner)
        .all<Pick<Artifact, 'object_key' | 'generated'>>()
    ).results;
  }
  /** Removes the account and returns the files its rows still named. */
  async deleteAccountRows(owner: string) {
    const authUser = await this.db
      .prepare('SELECT email FROM auth_users WHERE id=?')
      .bind(owner)
      .first<{ email: string }>();
    const statements: D1PreparedStatement[] = [
      this.db
        .prepare('DELETE FROM artifacts WHERE owner=? RETURNING object_key, generated')
        .bind(owner),
      // Shared sending limits still count the message, without saying whose it was.
      this.db.prepare('UPDATE mail_attempts SET owner=NULL WHERE owner=?').bind(owner),
    ];
    if (authUser?.email) {
      statements.push(
        this.db
          .prepare('DELETE FROM auth_verifications WHERE identifier=? OR identifier=?')
          .bind(`sign-in-otp-${authUser.email}`, `email-otp-sign-in-${authUser.email}`),
      );
    }
    statements.push(
      this.db.prepare('DELETE FROM auth_users WHERE id=?').bind(owner),
      this.db.prepare('DELETE FROM users WHERE id=?').bind(owner),
    );
    const [files] = await this.db.batch<Pick<Artifact, 'object_key' | 'generated'>>(statements);
    return files!.results;
  }
}
