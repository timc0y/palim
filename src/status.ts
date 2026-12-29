import type { Env } from './types.js';
import { Store, loginMode } from './store.js';
import { LIMITS } from './schema.js';
import { json } from './http.js';

// Only publish service-level states. Never include counts or request parameters.
export async function statusResponse(env: Env) {
  const cache = await caches.open('palim-availability');
  const key = new Request(env.ORIGIN + '/status.json');
  const cached = await cache.match(key);
  if (cached) return cached;
  const store = new Store(env.DB);
  const [mail, activity] = await Promise.all([
    store.capacity(),
    env.DB.prepare(
      `SELECT COUNT(*) FILTER(WHERE kind='render') AS renders,
    COUNT(*) FILTER(WHERE kind='upload') AS uploads
    FROM operations WHERE created_at>=unixepoch('now','start of day')`,
    ).first<{ renders: number; uploads: number }>(),
  ]);
  const login = loginMode(mail, env.PAUSE_REGISTRATION === 'true');
  const full =
    mail.daily >= LIMITS.globalDaily ||
    mail.monthly >= LIMITS.globalMonthly ||
    mail.daily - mail.codesDay >= LIMITS.globalDaily - LIMITS.loginDaily ||
    mail.monthly - mail.codesMonth >= LIMITS.globalMonthly - LIMITS.loginMonthly;
  const result = json({
    checked: new Date().toISOString(),
    registration: login === 'open' ? 'Open' : 'Paused',
    login: login === 'full' ? 'At capacity' : 'Available',
    create: activity!.renders >= LIMITS.globalRenderDaily ? 'At capacity' : 'Available',
    upload: activity!.uploads >= LIMITS.globalUploadDaily ? 'At capacity' : 'Available',
    delivery: env.PAUSE_DELIVERY === 'true' ? 'Paused' : full ? 'At capacity' : 'Available',
  });
  result.headers.set('Cache-Control', 'public, max-age=60');
  await cache.put(key, result.clone());
  return result;
}

// Scheduled Worker logs contain counts only. Never log requests or provider responses.
export async function reportCapacity(env: Env) {
  const mail = await new Store(env.DB).capacity();
  const counts = await env.DB.prepare(
    `SELECT
    (SELECT COUNT(*) FROM auth_users WHERE createdAt>=strftime('%Y-%m-%dT00:00:00.000Z','now')) AS registrationsToday,
    (SELECT COUNT(*) FROM auth_sessions WHERE createdAt>=strftime('%Y-%m-%dT00:00:00.000Z','now')) AS activeSessionsStartedToday,
    (SELECT COUNT(*) FROM artifacts WHERE expires_at<unixepoch()-900) AS overdue,
    (SELECT COUNT(*) FROM deliveries WHERE created_at>=unixepoch()-900 AND state IN ('unknown','rejected')) AS problems,
    (SELECT COUNT(*) FROM deliveries WHERE state='submitting' AND created_at<unixepoch()-900) AS stuck,
    (SELECT COUNT(*) FROM operations WHERE created_at>=unixepoch('now','start of day') AND kind='render') AS creationsToday,
    (SELECT COUNT(*) FROM operations WHERE created_at>=unixepoch('now','start of day') AND kind='upload') AS uploadsToday`,
  ).first<Record<string, number>>();
  if (!counts) throw new Error('Missing capacity snapshot');
  const pressure = Math.max(
    mail.codesDay / LIMITS.loginDaily,
    mail.codesMonth / LIMITS.loginMonthly,
    (mail.daily - mail.codesDay) / (LIMITS.globalDaily - LIMITS.loginDaily),
    (mail.monthly - mail.codesMonth) / (LIMITS.globalMonthly - LIMITS.loginMonthly),
    counts.creationsToday! / LIMITS.globalRenderDaily,
    counts.uploadsToday! / LIMITS.globalUploadDaily,
  );
  const snapshot = { event: 'palim.capacity', ...mail, ...counts };
  if (pressure >= 0.8 || counts.overdue || counts.problems || counts.stuck) console.warn(snapshot);
  else console.info(snapshot);
}
