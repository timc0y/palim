# Verification record

What has actually been checked, and what remains unverified.

## 10 December 2026: Gallery-light Allo redesign and hardening

Deployed to https://palim.pages.dev from `main` (commit `c5b7efa`, rebased onto
`b29076c` so the 8 December MCP OAuth grant-expiry changes stay intact). Worker
`palim` version `14edf11d-891f-42cc-96d9-1088925e163a`; Pages deployment
`8467f728.palim.pages.dev`. No D1 migration was involved, and no secrets,
sending domains, or unrelated Cloudflare infrastructure were altered (an
ephemeral 10-minute scoped deploy token was created for Wrangler and revoked
immediately afterwards).

Changes included:

- Self-hosted **Allo** (`AlloVariableFriendly` 1.2.4, OFL 1.1: `Allo-Friendly-Latin.woff2`,
  `Allo-Friendly-Extended.woff2`, `Allo-OFL.txt`) for UI chrome, replacing `IBM Plex Sans`;
  `IBM Plex Serif` reserved for book covers, spreads, and preview prose; `IBM Plex Mono` for
  commands, `/mcp`, and manuscript editing.
- Gallery-light monochrome + dissolving radial Morning Mist landing with the monochrome
  stacked-folio mark, open book spread, and visual `Create` / `Forward` journey plates;
  minimal 3-element `og.png`; quiet literary `coverSvg`; rounded 16px bar charts; and calm
  single-column browser preview.
- Single-layer `public/studio.css` with desktop left-rail navigation (`>= 56rem`), wrapped
  mobile tabs, folded-document Harbour icons, aligned mobile Shelf actions, and underlined
  consent `Switch account` link.
- Security and build hygiene: `Strict-Transport-Security` header on public HTTPS origins,
  `AUTH_RATE_LIMIT` guard on `/mcp` personal bearer-token authentication, O(n) chunked
  `dataUrl()`, and `-dirty` stamping in `npm run deploy`.

Pre-deploy verification on the exact deployed tree (`c5b7efa`): `npm audit --omit=dev --audit-level=high`
(0 vulnerabilities), privacy/secret scan across tracked and untracked files,
`prettier --check .`, `tsc --noEmit`, JS syntax checks, all 120/120 unit and
integration tests, `npm run build` dry-run Worker bundle (40 assets), and full
Chromium `scripts/runtime-proof.py --browser` (landing focus contrast 15.29:1,
placeholder contrast 18.43:1, workspace focus contrast 17.50:1, 320px/390px/1440px
and 200% zoom, CSP, packaged EPUB reflow, create/forward journeys, tenant
isolation, logout revocation, and visual inspection of rendered screens).

Post-deploy production smoke on `https://palim.pages.dev`:

- `200` on `/`, `/app`, `/privacy`, `/og.png`, `/fonts/Allo-Friendly-Latin.woff2` (`Access-Control-Allow-Origin: *`), `/palim-plugin.zip`, `/.well-known/oauth-protected-resource/mcp`, and `/.well-known/oauth-authorization-server`.
- Exact `401 SIGN_IN_REQUIRED` boundary on unauthenticated `GET /api/artifacts` and `401` on unauthenticated `/mcp`.
- `/privacy` serves the updated `"Access may continue until disconnected"` disclosure.
- Live headers confirmed: `Strict-Transport-Security: max-age=31536000; includeSubDomains`, strict `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `Permissions-Policy`.

Not verified on this build: authenticated production send through Cloudflare
Email, Amazon Personal Document Service import, a live valid OAuth refresh, and
physical e-ink Kindle rendering.

## 8 December 2026: MCP OAuth grant expiry

The follow-up browser check correction was deployed from commit `b8ef024`
as Worker version `5e47c0ea-1e46-4576-aa29-12668d4ccb35`. All 120
tests and formatting checks passed. After deployment the homepage and OAuth
discovery returned 200, and the privacy page showed the updated disclosure.
The authenticated browser check and a valid live refresh remain unverified.

Worker `palim` version `62e5dc8f-940b-48d2-bdfb-ced62641c579` was
deployed from commit `cf898e5`. The deployment completed after all 120
tests and type checks passed. The build and formatting checks also passed.
The Pages front door was unchanged.

After deployment, the public homepage and OAuth discovery returned 200, and
the privacy page showed the updated access disclosure. An invalid refresh
request to the live token endpoint returned 401 `invalid_client`; this
checks rejection, not the lifetime of a valid grant. A newly issued grant and
its refresh response have not been exercised live. Existing grants retain
their original expiry. No email was sent for verification.

## Previous deployment

On 1 December 2026 in the evening UTC the correctness handoff implementation was
deployed to https://palim.pages.dev from `main` (head `03b9b5d`, four commits on
top of the afternoon deployment). Worker `palim` version
`b48c7f77-6437-4f50-94a4-f5cdad639699`; Pages deployment `a514f413`. No
migration was involved. The deployment carries: the plot meaning contract
(aligned equal-length series, band-per-sample, increasing range, exact pin
positions) with repair-useful schema errors at no render debit; the
`list_artifacts` MCP recovery tool; rendering provenance — the source sidecar
now records effective rendering time and the deploying build's git revision,
injected through the new `BUILD_REVISION` variable, null when absent, with
EPUB byte-determinism untouched; the difficult-book corpus cases (long
headings, boundary tables, dense uncertainty plots); the rewritten press
DESIGN.md; the corrected press share image (the night-scene og image was live
until this deployment); and Worker observability enabled. Pre-deploy: 120/120
tests, tsc, format, preflight on the exact deployed tree. Post-deploy smoke:
homepage 200, exact `SIGN_IN_REQUIRED` boundary, OAuth discovery 200, strict
CSP, press og.png 200. The authenticated journey has not been exercised on
this build; the 30 November journey below remains the detailed evidence.
External uptime monitoring remains an open owner decision; physical e-ink,
fresh-host OAuth consent and the near-25-MiB provider boundary remain
unexercised as before.

## Previous deployment (same day, afternoon)

On 1 December 2026 in the afternoon UTC the press identity was deployed to
https://palim.pages.dev from `main` (head `bff79cf`, three commits on top of
the morning deployment: the identity move, the live-review fixes, formatting).
The visual identity moved from the night crossing to the press: the boat
device retired in favour of a pixel-drawn pilcrow in rubrication red, the
night, water, clouds and boats removed from the landing and Studio in favour
of paper, the Shelf harbour's boats replaced by packets in the post, and the
mark, lockup, favicon, share image and generated covers regenerated. No
migration was involved; the backend behavior is unchanged except the device
drawn on generated covers.

Worker `palim` was deployed as version `a2acfe8b-18d5-4d5b-aca5-22181a0871a4`
with unchanged bindings; Pages project `palim` was deployed as
`e49e10e9.palim.pages.dev` to production. No secrets, sending domains or
unrelated Cloudflare infrastructure were altered.

Pre-deploy verification on the exact deployed tree: Prettier `format:check`,
`tsc --noEmit`, JS syntax checks, all 115 tests, and the full Chromium
`--browser` runtime proof re-run against the new design — native assets, D1
identity, discovery and authentication boundaries, consent/PKCE, seven-tool
MCP flow, bearer token lifecycle, tenant isolation, logout revocation,
rendered focus contrast 14.87–15.98:1, placeholder contrast 17.13:1, mobile
layout, create and upload journeys. The visual assertions are semantic
(measured contrast and behavior), so the same proof verifies the new design
rather than encoding the old one. The visual direction itself was reviewed
live by the account holder in a browser against the local dev server, through
annotation-driven iteration, before deployment.

Post-deploy production smoke: `https://palim.pages.dev/` returned 200 serving
the press build (no crossing-scene markup; paper book-frame present);
unauthenticated `GET /api/artifacts` returned the exact `SIGN_IN_REQUIRED`
boundary; `/.well-known/oauth-authorization-server` returned 200; the strict
CSP header is served; the regenerated `packet.svg` and pilcrow `mark.svg` are
live. The holder has not yet exercised the authenticated journey on this
build; the 30 November journey below remains the detailed behavioral evidence
for Amazon import.

Known documentation debt at time of deployment: `DESIGN.md` still describes
the retired night-crossing identity and has not yet been rewritten; nautical
vocabulary survives in internal names (harbour zones `quay`/`water`/`fog`,
the `mark-boat.svg` filename) without user-facing effect.

## Previous deployment (same day, morning)

On 1 December 2026 at about 09:20 UTC the night-crossing rewrite was deployed
to https://palim.pages.dev from `main` (two-commit history, head `98777fc`).
The deployment carries the new mark, wordmark lockup and share image;
generated covers drawn from each book's title, shown on the result card, Shelf
and preview; the Shelf reporting each file's latest send state; the restyled
Studio, Privacy, consent and landing surfaces; the simplified shelf/landing
layout; and the backend hardening: persistence consolidated under one owner
with authentication once per operation, figure validation at schema intake,
migration `0009-drop-retired-indexes.sql`, and the deleted never-run proof
suite. The repository history was rewritten to a fresh root commit before this
deployment; commit hashes from before the rewrite are no longer reachable.

Migration `0009` was applied to production D1 `palim` immediately before the
Worker deploy (the only pending migration; it drops two indexes nothing
queries). Worker `palim` was deployed as version
`6fc781e6-394d-482d-8ce8-f12edd3a692c` with the existing bindings (OAUTH_KV,
EMAIL, D1 `palim`, R2 `palim-books`, rate limit, ORIGIN
`https://palim.pages.dev`, SENDER `reading@palim.timc0y.com`). Pages project
`palim` was then deployed as `3e4c80ef.palim.pages.dev` to production. No
secrets, sending domains or unrelated Cloudflare infrastructure were altered.

Pre-deploy local proof on the exact deployed tree: Prettier `format:check`,
`tsc --noEmit`, JS syntax checks, all 115 tests, and the full Chromium
`--browser` runtime proof (native assets, D1 identity, discovery and
authentication boundaries, consent/PKCE, seven-tool MCP flow, bearer token
lifecycle, tenant isolation, logout revocation, focus contrast 15.89-15.98:1,
mobile layout, create and upload journeys). The deploy command itself re-ran
preflight, typecheck, syntax checks and the full test suite before uploading.

Post-deploy production smoke: `https://palim.pages.dev/` returned 200 serving
the new build (night-scene and studio markers present); unauthenticated
`GET /api/account` returned `SIGN_IN_REQUIRED`;
`/.well-known/oauth-protected-resource/mcp` returned 200; the strict
`default-src 'self'` CSP header is served. Later on 1 December the account
holder exercised the deployed build in production and confirmed it works.
That is a holder confirmation without granular evidence: no artifact hashes,
receipt identifiers or Kindle-side observations were recorded for it, so the
30 November journey below remains the detailed behavioral evidence for Amazon
import.

## Live authenticated journey (30 November 2026)

On 30 November 2026 the offered journey was exercised end to end against the
production deployment at https://palim.pages.dev in a real
browser, with the account holder confirming Kindle-side evidence on their own
device. No addresses, tokens or private content are recorded here.

**Sign-in.** Email-code sign-in completed on production: a real six-digit code
was emailed to the account address and entered by hand. The first requested
code was not used; the **Resend** path was exercised and the second code
completed sign-in. Studio then loaded the existing account: one saved default
Kindle address, a personal sender alias, and three pre-existing OAuth grants
for MCP clients connected 23–25 November 2026.

**Create and typesetting.** A three-chapter Markdown manuscript (1,336
characters; headings, a list, a two-column table and a blockquote) was
submitted through Studio's Create a book. Production returned
`The Night Crossing Proof.epub` (39,365 bytes, displayed 38.4 KiB) at
10:33:54 UTC. The browser-downloaded file's SHA-256
(`c458e2730fb91efb41119f934d2ad00bb78ce9f9a4ebd43257d5ed6017a1d7ea`) matched
the checksum shown in the production File details dialog exactly. The archive
contains `mimetype`, `META-INF/container.xml`, `EPUB/package.opf`,
`nav.xhtml`, `title.xhtml`, `chapter-1.xhtml` to `chapter-3.xhtml`, `cover.png`
and `style.css`. The production browser preview rendered the full book.

**Send and Amazon import.** At 10:36:06 UTC (production D1 delivery record,
provider message id present, state `submitted`) the EPUB was sent from
the account's personal sender alias to the account's saved default Kindle
address. The receipt state became **Submitted** (Cloudflare acceptance). The
account holder subsequently confirmed with photographic evidence — a screenshot
at 13:35 UTC and a screen recording at 13:45 UTC — that the book appears in
their Kindle iOS app library, opens, and renders: the cover title page, the
interior title page (`Reading edition · 2026-11-30`), all three chapters with
justified hyphenated serif body text inheriting the app's dark theme, the
two-column four-row table with ruled rows, the italic blockquote, and the
reader footer `Page 5 of 5 · 100%`. The exact Amazon import time is unknown
inside the window between submission and the first confirmation (the holder
checked the library later, not continuously), so no import-latency claim is
made. This is Kindle **app** evidence; a physical e-ink Kindle remains
unverified.

**Unchanged forwarding.** `palim-sample.epub` (126,521 bytes, SHA-256
`d55b27ac3d0fc8ee59135c1ce3504cba914014a9c0239cde01769e63b56cf0b9`, internal
title _One stop of light_) was uploaded through Studio's Forward a file at
10:37:15 UTC. The browser-downloaded copy is byte-identical to the original
(`cmp` clean, same SHA-256), and the production File details checksum matched
both. At 13:36:40 UTC (production D1 delivery record, provider message id
present, state `submitted`) it was sent to the same Kindle address; the
receipt state became **Submitted**. At 15:30 UTC the forwarded copy had not
yet appeared in the holder's Kindle app, and the holder found no failure
notice when searching their email.

To isolate the variables, two control documents were submitted through the same
production paths: `control-minimal.epub` (a hand-made minimal valid EPUB, 1,784
bytes, SHA-256 `4edde8de14222eb239abf91adb5c9c9cb38d37e1e1c9c9a01703335e7546c83d`,
not produced by Palim) forwarded unchanged at 15:26:07 UTC, and a second
generated book `The Tide Line` created and sent at 15:26:47 UTC. Both delivery
records show state `submitted` with provider message ids.

**Resolution.** At 16:25 UTC the holder opened Amazon's own Send to Kindle web
page and uploaded a further copy of the same `palim-sample.epub` file directly.
That page's _Recently sent files_ list — reverse-chronological, matching the
exact send order — showed every document of the day **In library**:

| Document                        | Path                | Submitted (UTC) | In library by                     |
| ------------------------------- | ------------------- | --------------- | --------------------------------- |
| `The Night Crossing Proof.epub` | Palim email         | 10:36:06        | 13:35 (first visual confirmation) |
| `palim-sample.epub`             | Palim email         | 13:36:40        | 16:25                             |
| `control-minimal.epub`          | Palim email         | 15:26:07        | 16:25                             |
| `The Tide Line.epub`            | Palim email         | 15:26:47        | 16:25                             |
| `palim-sample.epub`             | Amazon web uploader | ~16:24          | within minutes                    |

The matrix settles the forwarding proof: the unchanged byte stream emailed
through Palim was accepted and imported by Amazon for both a Palim-generated
EPUB and a foreign EPUB not produced by Palim, alongside the two generated
books. Because `prepareEmail` re-verifies the stored bytes against the recorded
SHA-256 before every send (failing closed with `INTEGRITY_ERROR`), and the
stored bytes were independently confirmed byte-identical to the holder's
original upload, the attachment Amazon received is the exact original file.
Content was never the variable: the same file Amazon's web uploader converted
within minutes had spent over two hours invisible on the email path, so the
delay is email-path conversion/queue latency, not rejection. No failure notice
was ever received. This is direct empirical justification for the product's
receipt language: a `submitted` receipt coexisted with no visible arrival for
more than two hours before a successful import. Amazon failure emails, if any
are sent, go to the personal sender alias — an address with no inbox — and are
invisible to both Palim and the account holder.

**Personal MCP token lifecycle.** Through the production API backed by the
signed-in browser session: a personal token was created (`201`), then used as
an `Authorization: Bearer` credential against `https://palim.pages.dev/mcp` —
`initialize` returned server info and instructions, `tools/list` returned the
tool catalogue, and `list_destinations` returned the account's default
destination label and id without exposing the destination address;
`get_delivery` with a missing argument was correctly rejected as invalid input.
The token was then revoked (`200`), after which the same credential was
rejected with `401`. The temporary local copy of the token was deleted.
Creation had first been exercised through the Studio Settings UI, where the
confirm prompt appeared and the state changed to Active.

## CI and runtime coverage

The [Checks workflow](../.github/workflows/checks.yml) runs formatting, TypeScript,
behavioural tests, a dry-run bundle, production dependency audit and independent
EPUBCheck validation using a checksum-pinned distribution. Its Worker and Pages
proofs also enable the Chromium `--browser` branch of the runtime script.

The native proofs check identity and tenant isolation, logout revocation,
discovery, consent, PKCE, MCP creation, download hashes, deletion and refusal
without a destination. The Pages proof checks the actual service binding,
canonical OAuth origin, cookies, bearer tokens, bodies, private downloads and
wrong-origin refusal. Optional Chromium checks cover focus contrast, CSP
behaviour, packaged EPUB XHTML reflow, studio journeys and enlarged layouts. A
Chromium preview is not an EPUB-reader engine.

## Remaining limits

Not established by any check to date: physical e-ink Kindle rendering, the
25 MiB provider boundary with real mail, and a fresh external-client OAuth
consent grant (pre-existing grants were observed in the live journey, not
exercised). Amazon import latency on the email path ranged from minutes to
nearly three hours in the live journey; submission evidence is all Palim can
report, and it never infers device receipt from it. Local mail is captured; no
provider email is sent by local or CI proofs.

## Reproduce

```sh
npm ci
npm run check
npm run format:check
npm run build
npm audit --omit=dev --audit-level=high
python3 scripts/runtime-proof.py
python3 scripts/runtime-proof.py --pages
```

Add `--browser` to either runtime command for its isolated Chromium checks. If
the system Python does not have Playwright installed, use
`uv run --with playwright python scripts/runtime-proof.py --browser` (or the
equivalent `--pages --browser` form).
Runtime proofs use disposable local identities and storage and captured mail;
they do not contact Amazon or submit provider email. Use
`python3 scripts/runtime-proof.py --help` to list the modes.

The optional `python3 scripts/file-network-proof.py` checks workerd's public-only
outbound policy against a local private-network witness. It performs public GETs
but creates no identity, OAuth, storage or email bindings.
