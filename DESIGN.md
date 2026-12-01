# Palim visual system

Palim is a small press. Its material is print: typeset editions, title pages,
ruled tables, footnotes, colophons and proofs. Every surface is paper — the
landing, the Studio sheet, the trust pages — and the mark of the press is the
pilcrow, the typesetter's invisible paragraph mark, in rubrication red. The
treatment must stay subordinate to the two independent product journeys: create
an illustrated EPUB; forward an original EPUB or PDF unchanged. Code owns exact
literal values; this file owns surface boundaries, intent, and contracts.

Palim is not affiliated with Amazon or Kindle and never borrows their branding.

## 1. Owners

| File                         | Owns                                                                                                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `public/theme.css`           | Shared CSS tokens (`:root`), `@font-face` declarations, and canonical button, text-link and tag/chip primitives                                                                                  |
| `public/kindle.css`          | Landing page: hero, agent-to-book trace, book spread, MCP dock                                                                                                                                   |
| `public/studio.css`          | Studio: paper shell and sheet, create/upload forms, result card, Shelf harbour and rows, send slip, receipt, dialogs, Settings                                                                   |
| `public/style.css`           | Long-form trust surfaces: `/privacy` and `/authorize`                                                                                                                                            |
| `public/icons/packet.svg`    | The harbour packet: a file in the post, one per file in the Shelf harbour                                                                                                                        |
| `public/icons/mark-boat.svg` | The lockup device — the pilcrow, despite the historical filename. Written by `scripts/social-card.ts` from the one drawing in `src/figures.ts`; do not edit by hand                              |
| `public/mark.svg`            | Favicon, app tile and plugin icon: the pilcrow on a paper tile, written by the same script. `plugins/palim/assets/mark.svg` is an identical copy                                                 |
| `src/book-styles.ts`         | Canonical `PALIM_PALETTE`, `PALIM_FONTS`, EPUB `BOOK_CSS`, browser `PREVIEW_CSS`                                                                                                                 |
| `src/figures.ts`             | The device itself (`BOAT_ROWS`, `BOAT_COLOUR`, `boatMark` — historical names for the pilcrow rows), `coverSvg` (seeded texture and device), bar-chart SVGs, Mermaid `staticSvg` variable mapping |
| `scripts/social-card.ts`     | Generates the public Open Graph image, the lockup and tile files, and the landing cover image                                                                                                    |
| `scripts/example.ts`         | Generates local EPUB validation fixtures in `artifacts/`                                                                                                                                         |

## 2. Identity

- **Symbol:** the pilcrow, drawn once as pixel rows in `src/figures.ts`. Every use
  is produced from those rows: favicon and plugin tile, the lockup, the share
  image, and the cover device. There is one colour version — rubrication red
  with a deeper stem shade — and one two-tone ink version for covers. The
  pilcrow is the typesetter's own mark: invisible craft made visible, which is
  what the product does to a manuscript.
- **Wordmark:** lowercase `palim` in IBM Plex Serif 600, tracking `-0.02em`.
- **Lockup (owned by `public/theme.css`):** the device to the left of the wordmark,
  lifted so its foot rests on the word's baseline. Landing, Studio, Privacy,
  consent and the share image all use this one lockup; no surface sizes or
  spaces it differently.
- **Colour:** paper leads everywhere (`--paper`, `--surface`, `--field`), ink
  carries text (`--ink`, `--ink-soft`, `--muted`), and clay (`--clay`,
  `--clay-text`) is rubrication red — the scribe's second ink — reserved for the
  one primary action in a view and small accents. Status is never carried by
  colour alone.
- **The device is rationed.** It appears as the mark (lockup, favicon, cover) or
  the share image. It is not general decoration: no devices on forms, on
  sign-in or on empty controls.
- **Picture versus label:** operational labels stay literal. A file is
  `Not sent`, `Submitted`, `Not accepted` or `Status unknown`. It is never
  metaphorical in words.

## 3. Typography

- **IBM Plex Serif (400/600):** headlines at 400, the wordmark, file and book
  titles, dialog headings, cover titles and the browser preview's reading text.
- **IBM Plex Sans (400/600):** controls, labels, forms, settings, helper text,
  state messages and the trust pages.
- **IBM Plex Mono (400/500):** navigation on the landing page, code, commands,
  hashes, machine addresses, metadata, manuscript editing, status chips and
  harbour labels.
- **Manrope (400–800):** figure artwork inside generated books, cover subtitles
  and author lines, and the fallback for scripts Plex Serif's Latin subset lacks.
- **Copy discipline:** short, direct, slightly dry task-first sentences. Controls
  name their object (`Create EPUB`, `Upload to Shelf`, `Send to Kindle`); statuses
  say only what is known. Remove implementation residue, repeated orientation,
  and vague system copy.
- Fonts are self-hosted in `public/fonts/`; notices are in `THIRD_PARTY.md`.

## 4. Web surfaces

- **Home (`/`):** a paper page. A centred hero, then one agent-to-book trace: a
  prompt, its two tool names joined by a dotted route, and a book spread whose
  cover is a real generated cover image (`public/images/landing-cover.png`,
  written by `scripts/social-card.ts`). Below it, one panel holds the MCP
  address, the Codex commands and the setup links, all visible. The header links
  only to Studio and the source; the hero button is the way to the agent panel.
- **Studio (`/app`):** a cream sheet on the paper desk, filling the screen on
  phones. The header carries the lockup, four always-visible tabs (Create,
  Forward, Shelf, Settings) and a quiet Privacy link. When the header is too
  narrow or text is enlarged, the tabs drop to their own line under the lockup;
  nothing hides behind a menu. The lockup is the way home. Without JavaScript
  the tabs are hidden and Privacy stays. Errors live beside the failing
  operation. Initial account-load failure is a visible Studio-unavailable state
  with Retry.
- **Result card:** a created book shows its real cover, served from storage, and
  the page heading becomes `Your book is ready`. `Send to Kindle` is the primary
  action when the file fits in an email; Download and Preview are secondary.
- **Shelf:** rows sit directly on the sheet, divided by a hairline, with no outer
  card. A row is the cover (or the format, for an original), the name, one plain
  line of facts (status, expiry, copy number), then Send to Kindle and its icon
  and text actions. Only a submitted, unknown or rejected status is drawn as a
  chip. Once a file has been sent, a slim harbour strip appears above the rows
  with one packet per file: at the left when not sent or not accepted, further
  along when sending or submitted, and in the uncertain zone when the status is
  unknown. Before any send it is hidden, because every packet would sit in the
  same place. Arrival is never drawn, because Palim cannot see Amazon or the
  Kindle. The strip carries no words and is hidden from assistive technology.
- **Empty Shelf:** one line on expiry and the two ways to add a file.
- **Opening:** while the account loads, a short clay line runs under the header.
  The reload hint appears only if loading takes more than three seconds.
- **Send slip and receipt:** the Send dialog is a paper slip with dashed rules
  that names the file, the destination and that one email carries this exact
  file. The receipt state is a mono stamp. `Submitted` never implies Amazon
  import or device confirmation.
- **Privacy, consent and link pages (`/privacy`, `/authorize`, expired links):**
  plain paper panels with a hairline border and the shared lockup. Strict CSP
  still forbids inline `<style>`/`<script>` and inline `style` attributes.
- **Interactive baseline:** every interactive control has a rendered hit area of
  at least `44px` in both dimensions.
- **States (owned by `public/theme.css`):** each control answers the same way.
  - _Hover:_ a fill or edge change, never a move. Fields darken their border.
  - _Press:_ primary and secondary travel one pixel; ghosts and icons deepen
    their tint.
  - _Focus:_ one ring everywhere, two pixels of the surface's ink set two pixels
    out, following the control's corners. It is distinct from the current-tab bar
    and from hover.
  - _Waiting:_ a disabled control is always a waiting one. It dims, loses its
    shadow and shows `cursor: wait`. A worded button changes its label and holds
    its width; an icon becomes a small ring that turns, or holds still under
    reduced motion.
  - _Error:_ the message sits beside the failing control in `--danger` on
    `--danger-tint`; an invalid field takes the same red border. Limits and
    refusals use the same box.
  - _Destructive:_ quiet at rest, `--danger` on hover and press.
- **Motion:** nothing moves beyond the short press feedback. The press is still.
  Use the [Motion skill](https://github.com/motiondivision/ai-kit) before adding
  reveals, scroll-linked movement, page transitions or other animation.

## 5. Components

- **Actions (owned by `public/theme.css`):** one family at three weights. They
  share type (IBM Plex Sans 600 at `0.875rem`, 500 for ghost), a `44px` minimum
  hit area, one radius (`--action-radius`), the focus ring and `cursor: wait`
  while busy. Only fill and edge differ.
  1. **Primary** (default `button`, `a.button`, `.cta-primary`): clay with a soft
     top highlight and a short shadow, so it reads as the one raised thing on the
     page. One per view.
  2. **Secondary** (`.secondary`, `.line__copy`, `.cta-secondary`): the same shape
     in the surface colour with a hairline edge.
  3. **Ghost** (`.plain-button`, Shelf row links, utility links, footer links):
     text only, no underline, with a tinted fill on hover. Destructive ghosts
     (`.delete-trigger`, `.token-revoke`) turn `--danger-ink` on `--danger-tint`.
  - Primary and secondary travel one pixel on press; ghosts do not move. Colour
    transitions take 120ms and stop under `prefers-reduced-motion`.
  - A ghost that leads or ends a line is pulled out by its own padding so its
    text aligns with the edge it sits on.
  - Copy actions share `[data-result='copied']` (inverted ink) and
    `[data-result='selected']` (inset framed) feedback.
- **Small things that hold everywhere (owned by `public/theme.css`):** headings
  break evenly and sentences avoid a stranded last word; times, counts and
  statuses use tabular figures; the caret and text selection are clay; an
  address and its Copy button are joined into one object with square facing
  corners; a box that contains a button takes that button's radius plus the gap
  around it, so the two curves stay parallel.
- **Icon actions (`.icon-action` with `data-icon`):** a ghost drawn as a glyph, used
  only where the glyph is conventional and the label would crowd: close a dialog,
  delete or remove, download, file details. The words stay as the control's text
  for assistive technology and as its tooltip. Glyphs are plain line icons in
  `public/icons/ui-*.svg`, drawn through a CSS mask in the current text colour.
  Preview keeps its word and gains a small arrow (`.opens-new`) because it opens
  another tab. Copy keeps its word because the label changes to say it worked.
- **Text corrections:** `Change email` and `Resend code` sit beside a sentence, so
  they are underlined text links, not ghosts.
- **Links:** a link inside a sentence is underlined. A standalone link is a ghost
  action. Navigation (Studio tabs, the landing header, Privacy) is IBM Plex Mono
  with a two-pixel bar under the current view.
- **Tags, status pills & chips (owned by `public/theme.css`):** compact mono stamps
  encoding four tiers through border style, border weight, fill tone, and ink
  inversion: neutral (`draft`, `none`), pending/uncertain (`submitting`,
  `unknown`, dashed), confirmed (`submitted`, `active`, inverted) and attention
  (`rejected`, `Too large to email`).
- **File cover (`.file-cover`):** the stored cover image for a generated book, or a
  paper tile naming the format for an original. Palim never opens an original to
  draw one.
- **Few headings.** A screen has one page title and as few section headings as
  its content needs. Settings has three groups: Kindle (saved addresses, the
  form, and the sender to approve under a label), Agent and Account. Something
  that names one field or one value is a label, not a heading.
- **No ornaments on headings.** A heading is its words: no step numbers, counters,
  dots or empty-state badges beside it. A neutral fact (`Not sent`, `2 chapters`,
  `Copy 1 of 2`) is plain text; only a state that needs attention is a chip.
- **Rhythm.** Vertical space comes from one 8px scale on every surface: 4–8
  inside a group (a label and its field, a file's name and its facts), 16
  between a group and its actions, 24 between fields and under a section
  heading, 40–48 around sections and above a page title. Related things always
  sit closer than unrelated ones. Every Studio view starts its title and its
  content at the same offsets and on the same left edge.
- **Room over boxes.** Settings sections are separated by space and a hairline,
  not by cards. A Shelf row reads top to bottom at every width: name, one line of
  facts (status, expiry), then its actions. File size lives in File details only.
- **Say it once.** A fact appears in one place per screen. The harbour counts the
  files, so the Shelf heading is kept for structure but not shown; a finished
  book's heading and cover replace the `EPUB created` label; the landing page
  has no claims row or duplicate footer navigation.
- **Nothing folds away.** There are no accordions or plus-and-minus rows. Content
  that matters is shown; content that does not is removed. Author and language
  are two ordinary fields on the Create form, the Amazon instruction is one help
  sentence under the sender address, limits are a short list under Account, and
  the landing page shows its setup commands and links under the MCP address.
- **The one exception** is the personal token, because a secret should stay
  hidden until asked for and be cleared when put away. Its trigger is a labelled
  row ending in a `Manage` / `Done` button, not a plus sign.
- **Picker:** the Kindle picker is a native select drawn as a field with one small
  chevron.

## 6. Generated EPUB, preview, cover, and share image

- **`BOOK_CSS` invariants:** reflowable ordinary block flow, `em`-relative sizing
  only, inherited reader body font, automatic table layout, and **zero** hardcoded
  `color` or `background` rules on prose so reader fonts plus light, sepia, and
  dark themes inherit cleanly.
- **Cover text limits:** the embedded fonts draw Latin text only. A title, subtitle
  or author with other characters produces a warning on the book, not a silent
  blank cover.
- **Covers (`coverSvg`):** left-aligned title in IBM Plex Serif on cover paper,
  with a seeded texture of one-bit ink dashes above the title and below the text.
  The texture is generated from the title, so each book has its own pattern and
  the same title always draws the same cover. The two-tone pilcrow sits above the
  author as the press device, and is dropped when long metadata leaves no room.
  No colour, no greys in the texture, no illustration.
- **Cover storage:** the rasterized cover is stored beside the EPUB, served through
  the same signed, expiring links as the preview, and deleted with the book.
- **Share image:** a press card at 1200×630: paper sheet on the paper desk, the
  pilcrow lockup, the serif headline, one factual line, a hairline rule, domain
  and licence note. Written by `scripts/social-card.ts`.
- **Browser preview:** the real cover first, then the title and text in IBM Plex
  Serif on cream, with compact mono metadata. Contents start closed. Raster
  figures may keep an opaque white plate because transparency and reader
  inversion are unreliable.
- **Charts, Mermaid & illustrations:** map through `PALIM_PALETTE` and
  `PALIM_FONTS`; all EPUB figures are PNG-only via `rasterize()`. Diagrams may use
  geometry because it communicates data or structure.
- **Monochrome e-ink rule:** never encode meaning by colour alone in generated
  books. Use direct text labels, ring thickness, bar length, rule thickness, and
  bold labels so grayscale displays stay legible.

## 7. Responsive, accessibility & proof contracts

- Studio forms, shelf rows, dialogs, and settings must remain usable at 390px
  wide.
- Browser proof must continue to cover desktop/mobile landing and Studio,
  create/upload journeys, strict CSP, focus contrast, placeholder contrast,
  shelf target dimensions, account isolation, and reduced-motion behavior.
- Visual evidence belongs in `artifacts/`; exact-tree claims belong in
  `docs/verification.md`. Browser rendering is not physical Kindle rendering, and
  the cover has not been inspected on a physical Kindle.

## 8. Historical note

Before 1 December 2026 the identity was the night crossing: a boat carrying a
book across dark water. It was retired because the metaphor collided with a
neighbouring agent-infrastructure product and only ever served the delivery
step. Internal names still carry the history honestly: `BOAT_ROWS`/`boatMark` in
`src/figures.ts` are the pilcrow's rows, `mark-boat.svg` holds the pilcrow, and
the harbour zones are named `quay`/`water`/`fog`. Renaming them is cosmetic and
welcome; reintroducing the scenery is not.
