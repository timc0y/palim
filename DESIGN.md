# Palim visual system

Palim is a quiet digital press. Its web surfaces are gallery-light monochrome —
pure white (`--surface`), whisper stone (`--inset`), crisp charcoal ink
(`--ink`), hairline dividers (`--line`), and one restrained cool-silver-to-sand
morning mist (`--mist`) reserved for the landing horizon, the Shelf harbour, and
setup-return guidance. Serif typography is reserved strictly for books: covers,
book spreads, and the browser reading preview. The treatment stays subordinate to
the two independent product journeys: create an illustrated EPUB; forward an
original EPUB or PDF unchanged. Code owns exact literal values; this file owns
surface boundaries, intent, and contracts.

Palim is not affiliated with Amazon or Kindle and never borrows their branding.

## 1. Owners

| File                         | Owns                                                                                                                                                                             |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `public/theme.css`           | Shared CSS tokens (`:root`), `@font-face` declarations, brand lockup, and canonical pill button, text-link and status chip primitives                                            |
| `public/kindle.css`          | Landing page: morning-mist hero, agent-to-book trace, book spread, MCP dock                                                                                                      |
| `public/studio.css`          | Studio: white sheet on stone paper, create/upload forms, result card, Shelf harbour and rows, send dialog, receipt, dialogs, Settings                                            |
| `public/style.css`           | Long-form trust surfaces: `/privacy`, `/authorize` and link-recovery pages                                                                                                       |
| `public/icons/packet.svg`    | Minimal rounded file-packet marker drawn in the Shelf harbour                                                                                                                    |
| `public/icons/mark-boat.svg` | The lockup device — two offset monochrome folio planes (historical filename). Written by `scripts/social-card.ts` from the sole drawing in `src/figures.ts`; do not edit by hand |
| `public/mark.svg`            | Favicon, app tile and plugin icon: the stacked-folio mark on a soft stone tile, written by the same script. `plugins/palim/assets/mark.svg` is an identical copy                 |
| `src/book-styles.ts`         | Canonical `PALIM_PALETTE`, `PALIM_FONTS`, EPUB `BOOK_CSS`, browser `PREVIEW_CSS`                                                                                                 |
| `src/figures.ts`             | The device itself (`PALIM_MARK_GRID`, `PALIM_MARK_COLOUR`, `palimMark`), `coverSvg` (clean typographic cover + press seal), bar/plot SVGs, Mermaid variable mapping              |
| `scripts/social-card.ts`     | Generates the public Open Graph image (`public/og.png`), the lockup and tile files, and the landing cover image (`public/images/landing-cover.png`)                              |
| `scripts/example.ts`         | Generates local EPUB validation fixtures in `artifacts/`                                                                                                                         |

## 2. Identity

- **Symbol:** the stacked-folio mark — two clean, offset monochrome folio planes
  drawn once on a 20×22 viewBox in `src/figures.ts`. Every use derives from that
  drawing: favicon and plugin tile, the lockup, the share card, and the cover
  press mark.
- **Wordmark:** `Palim` in Allo 600, tracking `-0.025em`.
- **Lockup (owned by `public/theme.css`):** the monochrome folio mark to the left
  of the wordmark. Landing, Studio, Privacy, consent, recovery and the share
  image all use this one lockup.
- **Colour:** gallery-light monochrome leads everywhere (`--surface`, `--inset`,
  `--paper`, `--ink`, `--muted`, `--line`). One pale morning mist (`--mist`,
  `--mist-hero`) provides calm atmosphere without competing accent colours.
  Muted crimson (`--danger`, `--danger-tint`) is reserved strictly for errors,
  refusals and destructive hover states. Status is never carried by colour alone.
- **The device is rationed.** It appears as the mark (lockup, favicon, cover) or
  the share card. It is not general decoration.
- **Picture versus label:** operational labels stay literal. A file is
  `Not sent`, `Submitted`, `Not accepted` or `Status unknown`. It is never
  metaphorical in words.

## 3. Typography

- **Allo (variable `opsz` 9–32, `wght` 400–700, `ROND` 50 Friendly):** UI chrome everywhere —
  display headlines at 600 with tight negative tracking and automatic optical sizing,
  wordmark, navigation, controls, labels, forms, settings, dialogs and trust pages.
- **IBM Plex Serif (400/600):** books only — cover titles, chapter spreads, and
  the browser preview's reading prose and headings.
- **IBM Plex Mono (400/500):** code, `/mcp` addresses, CLI commands, checksums,
  and manuscript editing.
- **Manrope (400–800):** figure artwork inside generated books, cover subtitles
  and author lines, and the fallback for scripts Plex Serif's Latin subset lacks.
- **Copy discipline:** short, direct, task-first sentences. Controls name their
  object (`Create EPUB`, `Upload to Shelf`, `Send to Kindle`); statuses say only
  what is known.
- Fonts are self-hosted in `public/fonts/`; notices are in `THIRD_PARTY.md`.

## 4. Web surfaces

- **Home (`/`):** crisp white with a soft morning-mist wash across the top hero.
  A minimal header (`Palim`, `Studio`, `GitHub`), centred hero with eyebrow,
  regular-weight headline (`Reading, delivered to your Kindle`), subtitle and
  dual pill actions (`Connect an agent`, `Forward a file`). Below it, one calm
  stone container holds the prompt trace (`create_book` → `send_document`) and
  open book spread featuring the real generated cover
  (`public/images/landing-cover.png`), followed by the visible MCP dock.
- **Studio (`/app`):** on desktop (`>= 56rem`) when signed in, a persistent stone
  left rail (`--inset`) holds the lockup, vertical navigation (Create, Forward,
  Shelf, Settings) and Privacy at the foot beside a full-height white workspace
  with natural document scrolling. On phones and narrow viewports, the top bar
  carries the lockup, Privacy and always-visible wrapped tabs underneath; nothing
  hides behind a menu.
- **Result card:** a created book shows its real cover, served from storage, and
  the page heading becomes `Your book is ready`. `Send to Kindle` is the primary
  action when the file fits in an email; Download and Preview are secondary.
- **Shelf:** rows sit directly on the sheet, divided by hairlines, with no outer
  card. Once a file has been sent, a quiet mist harbour strip appears above the
  rows with one packet per file across unsent, submitted and uncertain zones.
  Arrival is never drawn, because Palim cannot see Amazon or the Kindle.
- **Send dialog and receipt:** clean white dialog and receipt card separated by
  hairlines. Receipt state is a calm status pill (`Submitted`, `Status unknown`,
  `Not accepted`). `Submitted` never implies Amazon import or device
  confirmation.
- **Privacy, consent and link pages (`/privacy`, `/authorize`, recovery links):**
  clean white panels with hairline borders and the shared lockup. Strict CSP
  forbids inline `<style>`/`<script>` and inline `style` attributes.
- **Interactive baseline:** every interactive control has a rendered hit area of
  at least `44px` in both dimensions.
- **States (owned by `public/theme.css`):**
  - _Hover:_ clean fill or border shift, never layout movement.
  - _Press:_ primary and secondary travel one pixel; ghosts deepen their tint.
  - _Focus:_ one ring everywhere, two pixels of `--ink` set two pixels out.
  - _Waiting:_ disabled controls dim and show `cursor: wait`; icon actions spin
    under `prefers-reduced-motion: no-preference`.
  - _Error:_ adjacent muted crimson message and field border.
  - _Destructive:_ quiet at rest, `--danger-ink` on `--danger-tint` on hover.

## 5. Components

- **Actions (owned by `public/theme.css`):** one pill family (`--action-radius: 999px`)
  at three weights sharing type, `44px` minimum hit area, focus ring and wait
  behaviour:
  1. **Primary** (`button`, `a.button`, `.cta-primary`): solid matte ink
     (`--ink`) with crisp white text. One primary emphasis per view.
  2. **Secondary** (`.secondary`, `.line__copy`, `.cta-secondary`): white pill
     with a `--control-line` hairline border.
  3. **Ghost** (`.plain-button`, Shelf utility links, footer links): text only,
     soft `--subtle` fill on hover; destructive ghosts turn `--danger-ink` on
     `--danger-tint`.
- **Nothing folds away.** No accordions except the personal MCP token secret,
  whose trigger ends in `Manage` / `Done`.
- **Picker:** native select with a clean chevron icon.

## 6. Generated EPUB, preview, cover, and share image

- **`BOOK_CSS` invariants:** reflowable ordinary block flow, `em`-relative sizing
  only, inherited reader body font, automatic table layout, and **zero** hardcoded
  `color` or `background` rules on prose so reader fonts plus light, sepia, and
  dark themes inherit cleanly.
- **Cover text limits:** embedded fonts draw Latin text only; unsupported
  characters produce a warning on the book instead of a silent blank cover.
- **Covers (`coverSvg`):** calm literary typography on warm cover paper
  (`#faf9f5`) — a single short ink top rule, left-aligned `IBM Plex Serif` title,
  quiet subtitle, and a bottom hairline with optional author and the monochrome
  stacked-folio press mark. No decorative dash noise, no colour, fully e-ink
  safe.
- **Share image (`public/og.png`):** minimal 1200×630 card with the soft
  morning-mist wash over white, the `Palim` lockup, one two-line regular-weight
  headline (`Reading, delivered / to your Kindle`), one short descriptor line,
  and the domain. Written by `scripts/social-card.ts`.
- **Browser preview (`PREVIEW_CSS`):** calm single-column reading measure
  (`42rem` max) on `#fdfdfb`, quiet sans top bar, real cover, collapsible
  contents, generous `1.78` serif prose, clean figure captions and ruled tables.
- **Monochrome e-ink rule:** never encode meaning by colour alone in generated
  books. Use direct labels, line/dash weight, bar length and tabular figures.

## 7. Responsive, accessibility & proof contracts

- Studio forms, shelf rows, dialogs, and settings must remain usable at 390px
  and 320px (including 200% font size) without horizontal overflow.
- Browser proof continues to cover desktop/mobile landing and Studio,
  create/upload journeys, strict CSP, focus contrast, placeholder contrast,
  shelf target dimensions, account isolation, and reduced-motion behaviour.
- Visual evidence belongs in `artifacts/`; exact-tree claims belong in
  `docs/verification.md`. Browser rendering is not physical Kindle rendering.

## 8. Historical note

Internal filenames `mark-boat.svg` and harbour zones `quay`/`water`/`fog` retain
historical names without user-facing effect.
