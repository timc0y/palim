# Verification record

What has actually been checked, and what remains unverified.

## Undeployed changes

The night-crossing identity work on branch `night-crossing-identity` (working
tree of 30 November 2026) is committed but not deployed. The
"Latest deployment" record below still describes what `palim.pages.dev` serves.

Net effect of the work: new mark, wordmark lockup and share image; generated
covers drawn from each book's title, rasterized and stored beside the EPUB and
shown on the result card, Shelf and preview; the Shelf reporting each file's
latest send state; Studio, Privacy and consent restyled; the menu replaced by
four always-visible header tabs; one shared button/link family and one control
state system across Studio and the landing page; one disclosure style, icon
actions, and a real generated cover on the landing page; one mark drawing that
generates the favicon, lockup, share image mark and cover mark; dead assets, stylesheets,
scripts and tokens removed. Rest, hover, press, focus and disabled states were
inspected on forced-state sheets for light and dark surfaces, and spacing,
wrapping and corner details on double-density close-ups.

Committed on the same branch on 30 November 2026, also undeployed: the
roast-driven cleanup and the persistence refactor.
The cleanup removed dead assets, selectors,
tokens, unreachable branches and a masking bug, condensed this record, and
corrected scared copy that live proof had already resolved. The refactor gives
persistence one owner: `Palim` authenticates once per operation instead of
every store method re-checking the account, all D1 access lives in `Store`
(routes and MCP consume service use-cases against a compile-enforced private
store), identity reconciliation no longer writes on every authenticated read,
the delivery outcome write no longer hides inside the provider catch, figure
references are validated at intake instead of silently dropped at render, and
migration `0009-drop-retired-indexes.sql` drops two indexes nothing queries.
Account deletion gained its first behavioural test. 115 tests pass, and the
disposable native workerd/D1/R2/OAuth/MCP runtime proof passed after the
refactor. Migration `0009` must be applied to production D1 when this work
deploys.

Further committed on the same day: the shelf/landing/prose refinement
and the shared figure plate. After those commits the
full Chromium runtime proof passed again end-to-end (navigation, mobile
layout, create and upload journeys, focus contrast 15.89-15.98:1) and 115
tests pass. The branch is ahead of the deployed production build.

Local checks passed on that tree: Prettier `format:check`, `tsc --noEmit`, JS
syntax checks, `npm run build`, `npm run example`
(`artifacts/palim-sample.epub`, `132,365` bytes, SHA-256
`1be67d0e8a7443290ad24d253f49da1b00cb0c8f5fe70fce37ecfeaffab431b0`), all 111
unit and behavioural tests, and both
`uv run --with playwright python scripts/runtime-proof.py --browser` and
`--pages --browser` (home focus contrast `15.89:1`, workspace focus contrast
`15.98:1`, placeholder contrast `17.13:1`). Rasterized covers, the share image
and the restyled pages were inspected by eye at 1280-1440px and 390px wide.
Motion was not watched in a browser: the bob is checked only as CSS behind a
`prefers-reduced-motion` guard.

Not checked: EPUBCheck (no local Java runtime; CI runs it), the Shelf strip and
row chips with real submitted, rejected or unknown sends in a browser (covered
by a service test only), the tide cover on a physical Kindle, Amazon import, and
anything on production. Cover text outside the embedded Latin glyphs, such as
Cyrillic, Greek, Arabic or CJK, is still missing from the rasterized cover; the
book now carries a warning saying so. The gap predates this work: the embedded Manrope
instances hold 223 Latin glyphs. Drawing those scripts
needs more embedded fonts, which has not been decided.

## Latest deployment

On 25 November 2026 at 19:54 UTC the pre-redesign source was deployed to
https://palim.pages.dev (no new D1 migrations; remote D1 `palim`
`7328bb73-47d8-415c-9c21-7efe595961e8` remains at `0008-mcp-token.sql`). Worker
`palim` in account `04d3e478b1ddf0f5147120cacbf430de` was deployed as version
`1b079c8c-a984-40f0-b968-c19518f73b14` (previous version
`584142ec-4096-4611-a91b-05a400d61bab`), and Cloudflare Pages project `palim`
was deployed to production deployment `1a66ef4a-0af4-437e-8dbe-5237f854fb56`
(`https://1a66ef4a.palim.pages.dev`, previous
`20b3ac49-09b7-413a-a201-c92bbd96a9fd`) at https://palim.pages.dev. No secrets,
sending domains (`reading@palim.timc0y.com`), or unrelated Cloudflare
infrastructure were altered.

Public GET checks against `https://palim.pages.dev` matched all 34 served
public routes (`/`, `/app`, `/privacy`, and all 31 non-HTML files under
`public/`, including the night-crossing artwork `icons/cloud.svg`,
`icons/tide.svg`, and `icons/boat.svg`, updated `og.png`, client scripts,
stylesheets, self-hosted fonts, licence files, `mark.svg`, `robots.txt`,
`palim-plugin.zip`, and `palim-plugin.sha256`) byte for byte against the deployed source, while `/index.html`, `/app.html`, and `/privacy.html` returned HTTP
`307` canonical clean-URL redirects. `/`, `/app`, and `/privacy` returned strict
`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`
CSP headers. Unauthenticated `GET /api/account` (`SIGN_IN_REQUIRED`) and
`GET /mcp` returned `401`; an invalid Personal MCP bearer on `POST /mcp`
returned `401` (`UNAUTHORISED`); `/.well-known/oauth-protected-resource/mcp`
returned `200` advertising `https://palim.pages.dev/mcp` and
`https://palim.pages.dev`; and retired sample routes (`/sample.epub`,
`/sample.html`, `/example.json`) returned `404`. The served `palim-plugin.zip`
is `2,402` bytes with SHA-256
`4358c29a3d5a32cbac82a514c60ae69cff3470b0901f4c62e2b72a35cda455ed`.

Local checks passed before that deployment: Prettier `format:check`,
`tsc --noEmit`, JS syntax checks, `npm audit --omit=dev --audit-level=high` (`0`
vulnerabilities), `npm run build`, `npm run example` (`artifacts/palim-sample.epub`,
`126,521` bytes, SHA-256
`d55b27ac3d0fc8ee59135c1ce3504cba914014a9c0239cde01769e63b56cf0b9`), all 108 unit
and behavioural tests (including the six minimal monochrome visual primitives
`plot`, `graph`, `trace`, `anatomy`, `equation`, and `table`, `wide: true` 90°
rotated plates, native EPUB3 `noteref`/`footnote` markup, and the `nav.xhtml`
`loi` Artifacts index), and both
`uv run --with playwright python scripts/runtime-proof.py --browser` and
`--pages --browser` (home focus contrast `15.89:1`, workspace focus contrast
`14.49:1`, placeholder contrast `14.24:1`, zero horizontal overflow from `320px`
to `1440px` and at `200%` text zoom). Visual inspection of `resvg`-rasterized
PNGs verified the minimal cover and all six visual primitives. Local EPUBCheck
was not run on this machine because no Java runtime is installed; CI runs

An earlier change switched the canonical Cloudflare
Pages front door from `https://palim-timc0y.pages.dev` to
https://palim.pages.dev (Worker `ae2ab2a1-7022-464b-805c-20e2d0dce47a`, Pages
`b03b094f-39b1-4c64-9a12-0ac0dc0cd119`). Legacy project `palim-timc0y` remains
intact temporarily and refuses requests with HTTP `400` (`ORIGIN`) so old
bookmarks cannot create split OAuth metadata.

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
