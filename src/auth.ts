import { privatePage } from './private-page.js';
import { authentication } from './login.js';
import { z } from 'zod';
import { PalimError, invariant } from './errors.js';
import { checkOrigin, equalToken, hmac, readJson, json } from './http.js';
import { escapeXml as e } from './xml.js';
import { LIMITS } from './schema.js';
import { Store } from './store.js';
import type { Env } from './types.js';
import { permissionLabel } from './permissions.js';
import { clientName } from './oauth.js';

export function returnPath(value: string | null): string {
  if (
    !value ||
    value.length > 4000 ||
    /[\u0000-\u001f\u007f\\]/.test(value) ||
    !value.startsWith('/') ||
    value.startsWith('//')
  )
    return '/app';
  const parsed = new URL(value, 'https://palim.invalid');
  // Dot segments can normalise to a leading double slash, which a browser reads as another host.
  if (parsed.pathname.startsWith('//')) return '/app';
  return parsed.pathname + parsed.search;
}
async function currentSession(
  request: Request,
  env: Env,
): Promise<{ id: string; name: string; email: string } | null> {
  const current = await authentication(env).api.getSession({ headers: request.headers });
  if (!current) return null;
  await new Store(env.DB).reconcileUser(current.user.id, current.user.name);
  return {
    id: current.user.id,
    name: current.user.name,
    email: current.user.email,
  };
}
export async function session(request: Request, env: Env): Promise<string | null> {
  return (await currentSession(request, env))?.id ?? null;
}
export async function requireSession(request: Request, env: Env) {
  const account = await currentSession(request, env);
  if (!account) throw new PalimError('SIGN_IN_REQUIRED', 'Sign in to Palim to continue.', 401);
  return account;
}
export async function authRoute(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname === '/auth/login' && request.method === 'GET') {
    return new Response(null, {
      status: 302,
      headers: {
        Location: `/app?returnTo=${encodeURIComponent(returnPath(url.searchParams.get('returnTo')))}`,
        'Cache-Control': 'no-store',
      },
    });
  }
  if (url.pathname === '/auth/logout' && request.method === 'POST') {
    checkOrigin(request, env.ORIGIN);
    const response = await authentication(env).handler(
      new Request(`${env.ORIGIN}/auth/sign-out`, request),
    );
    if (!response.ok) return response;
    const headers = new Headers(response.headers);
    headers.set('Location', returnPath(url.searchParams.get('returnTo')));
    return new Response(null, { status: 303, headers });
  }
  if (url.pathname.startsWith('/auth/')) {
    if (
      request.method !== 'POST' ||
      !['/auth/email-otp/send-verification-otp', '/auth/sign-in/email-otp'].includes(url.pathname)
    )
      throw new PalimError('NOT_FOUND', 'No such sign-in operation.', 404);
    checkOrigin(request, env.ORIGIN);
    if (url.pathname === '/auth/email-otp/send-verification-otp') {
      const parsed = z
        .object({
          email: z
            .email()
            .max(254)
            .transform((s) => s.trim().toLowerCase()),
          type: z.literal('sign-in'),
        })
        .strict()
        .safeParse(await readJson(request, 2048));
      if (!parsed.success) throw new PalimError('LOGIN_EMAIL', 'Enter a valid inbox email.', 400);
      const { id: claim, mode } = await new Store(env.DB).claimLogin(
        await hmac(env.SIGNING_SECRET, `login\n${parsed.data.email}`),
        parsed.data.email,
        await hmac(
          env.SIGNING_SECRET,
          `login-network:${Math.floor(Date.now() / 86400000)}:${request.headers.get('CF-Connecting-IP') ?? 'unknown'}`,
        ),
        env.PAUSE_REGISTRATION === 'true',
      );
      if (mode === 'full')
        return json(
          {
            code: 'LOGIN_FULL',
            message:
              'Sign-in capacity is full. No code was sent. Check service status before trying again.',
          },
          429,
        );
      const delivery = { failed: false };
      if (claim) {
        const sent = await authentication(env, claim, delivery).handler(
          new Request(request, { body: JSON.stringify(parsed.data) }),
        );
        if (!sent.ok && !delivery.failed && mode === 'open')
          return json(
            {
              code: 'LOGIN_LIMIT',
              message: 'We could not confirm a new code. Wait a minute before trying again.',
            },
            429,
          );
      }
      if (delivery.failed && mode === 'open') {
        return json(
          {
            code: 'LOGIN_EMAIL',
            message:
              'The sign-in email could not be sent right now. Request another code after a minute.',
          },
          503,
        );
      }
      return json({
        returningOnly: mode === 'returning',
        limited: !claim && mode === 'open',
        resendAfterSeconds: LIMITS.loginResendSeconds,
        message: 'If a code can be sent, it will arrive shortly. Check your inbox and spam folder.',
      });
    }
    const parsed = z
      .object({
        email: z
          .email()
          .max(254)
          .transform((s) => s.toLowerCase()),
        otp: z.string().regex(/^\d{6}$/),
      })
      .strict()
      .safeParse(await readJson(request, 2048));
    if (!parsed.success)
      throw new PalimError('LOGIN_CODE', 'Enter the six-digit sign-in code from your inbox.', 400);
    const response = await authentication(env).handler(
      new Request(request, { body: JSON.stringify(parsed.data) }),
    );
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'no-store');
    return new Response(response.body, { status: response.status, headers });
  }
  if (url.pathname === '/authorize') {
    const account = await currentSession(request, env);
    if (!account)
      return new Response(null, {
        status: 302,
        headers: {
          Location: `/auth/login?returnTo=${encodeURIComponent(url.pathname + url.search)}`,
          'Cache-Control': 'no-store',
        },
      });
    const owner = account.id;
    if (request.method === 'GET') {
      const auth = await env.OAUTH_PROVIDER.parseAuthRequest(request),
        details = await env.OAUTH_PROVIDER.describeConsent(auth),
        consent = await env.OAUTH_PROVIDER.beginConsent(auth);
      consent.headers.set('Content-Type', 'text/html; charset=utf-8');
      consent.headers.set('Cache-Control', 'no-store');
      const ownerProof = await hmac(env.SIGNING_SECRET, `${owner}\n${consent.handle}`);
      const destination = new URL(auth.redirectUri).host || details.redirectHost;
      const page = privatePage(
        'Connect your agent',
        `
        <div class="consent-account"><span>Signed in as <strong>${e(account.email || account.name)}</strong></span><form method="post" action="/auth/logout?returnTo=${e(encodeURIComponent(url.pathname + url.search))}"><button type="submit" class="plain-button">Switch account</button></form></div>
        <section class="consent-destination"><h2>Application</h2>
        <dl><dt>Name</dt><dd><bdi>${e(details.clientName)}</bdi></dd><dt>Destination</dt><dd><code class="consent-host">${e(destination)}</code></dd></dl>
        <p>Check the destination. The application chooses its own name.</p>${details.redirectIsLoopback ? '<p>Another process on this device could be listening at this local destination.</p>' : ''}</section>
        <section aria-labelledby="requested-access"><h2 id="requested-access">Requested permissions</h2>
        ${details.scope.length ? `<ul>${details.scope.map((s) => `<li>${e(permissionLabel(s))}</li>`).join('')}</ul>` : '<p>None. This application can’t read your files, make books or send them.</p>'}
        <p><a href="/privacy#agent-access" target="_blank" rel="noreferrer" aria-label="Access may continue until disconnected (opens in a new tab)">Access may continue until disconnected</a>. Disconnect under Connected applications in Settings.</p></section>
        <form class="consent-actions" method="post" action="/authorize">
        <input type="hidden" name="handle" value="${e(consent.handle)}"/>
        <input type="hidden" name="ownerProof" value="${ownerProof}"/>
        <button name="decision" value="allow">Connect agent</button><button class="secondary" name="decision" value="deny">Cancel</button></form>`,
      );
      return new Response(page, { headers: consent.headers });
    }
    if (request.method === 'POST') {
      checkOrigin(request, env.ORIGIN);
      const form = await request.formData();
      const handle = form.get('handle');
      invariant(
        typeof handle === 'string' && handle.length < 1000,
        'CONSENT',
        'Invalid consent request.',
      );
      invariant(
        typeof form.get('ownerProof') === 'string' &&
          equalToken(
            String(form.get('ownerProof')),
            await hmac(env.SIGNING_SECRET, `${owner}\n${handle}`),
          ),
        'CONSENT',
        'This consent belongs to a different signed-in account.',
      );
      if (form.get('decision') !== 'allow') {
        const denied = await env.OAUTH_PROVIDER.denyConsent(request, handle);
        return new Response(null, { status: 302, headers: denied.headers });
      }
      const approved = await env.OAUTH_PROVIDER.approveConsent(request, handle);
      const { redirectTo } = await env.OAUTH_PROVIDER.completeAuthorization({
        request: approved.request,
        userId: owner,
        metadata: { clientName: await clientName(env.OAUTH_PROVIDER, approved.request.clientId) },
        scope: approved.request.scope,
        props: { userId: owner },
      });
      approved.headers.set('Location', redirectTo);
      return new Response(null, { status: 302, headers: approved.headers });
    }
  }
  return null;
}
