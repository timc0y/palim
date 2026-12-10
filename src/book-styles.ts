export const PALIM_PALETTE = {
  paper: '#f6f6f3',
  coverPaper: '#faf9f5',
  previewPaper: '#fdfdfb',
  surface: '#ffffff',
  inset: '#f5f5f2',
  ink: '#141413',
  inkSoft: '#4c4b46',
  muted: '#6f6e69',
  accent: '#141413',
  accentDeep: '#0d0d0c',
  screen: '#eaeae6',
  line: '#eaeae6',
  field: '#ffffff',
} as const;

export const PALIM_FONTS = {
  reading: 'Manrope, sans-serif',
  display: '"IBM Plex Serif", Manrope, serif',
  mono: '"IBM Plex Mono", monospace',
} as const;

// EPUB keeps ordinary block flow and zero hardcoded colours so Kindle Light, Sepia and Dark inherit natively.
export const BOOK_CSS = `
body { box-sizing: border-box; max-width: 38em; margin: 0 auto; padding: 0 .75em; font-size: 1em; line-height: 1.6; overflow-wrap: break-word; }
h1, h2, h3 { line-height: 1.2; font-weight: normal; page-break-after: avoid; break-after: avoid; }
h1 { font-size: 1.75em; margin: 0 0 .75em; }
h2 { font-size: 1.25em; margin: 2em 0 .65em; font-weight: bold; }
h3 { font-size: 1.05em; margin: 1.5em 0 .5em; font-weight: bold; }
p { margin: 0 0 1em; orphans: 3; widows: 3; }
a { text-decoration: underline; }
img { display: block; max-width: 100%; height: auto; margin: 0; }
.chapter-heading { margin: 2.5em 0 1.75em; page-break-inside: avoid; break-inside: avoid; }
[dir="rtl"] .chapter-number { text-align: right; }
.chapter-number { font-size: .82em; letter-spacing: .04em; margin: 0 0 .6em; opacity: .65; }
.chapter-heading h1 { margin: 0; }
figure { max-width: 32em; margin: 1.85em 0; page-break-inside: avoid; break-inside: avoid; }
.figure-bars img { width: 100%; max-width: 24em; }
figcaption { font-size: .84em; font-style: italic; line-height: 1.5; margin-top: .7em; opacity: .82; }
.figure-number { font-style: normal; font-weight: bold; margin-right: .4em; }
.noteref { font-size: .72em; vertical-align: super; line-height: 0; text-decoration: none; padding: 0 .12em; }
.footnotes { margin-top: 2.5em; padding-top: 1em; border-top: 1px solid; font-size: .84em; line-height: 1.5; }
.footnote { margin: 0 0 .6em; }
.footnote p { margin: 0; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; font-size: .84em; line-height: 1.65; padding: .2em 0 .2em 1.2em; margin: 1.5em 0; }
code { font-family: monospace; }
blockquote { margin: 1.5em 0; padding-inline-start: 1.25em; font-style: italic; opacity: .85; }
hr { width: 22%; margin: 1.75em auto; border: 0; border-top: 1px solid; opacity: .4; }
blockquote p { margin: 0; }
blockquote > p + p { margin-block-start: .75em; }
table { border-collapse: collapse; width: 100%; font-size: .85em; line-height: 1.5; margin: 1.5em 0; border-top: 1px solid; border-bottom: 1px solid; }
th, td { overflow-wrap: anywhere; padding: .65em .5em; border-bottom: 1px solid; text-align: start; vertical-align: top; }
th { font-size: .88em; font-weight: bold; border-bottom: 1px solid; }
tbody tr:last-child td { border-bottom: 0; }
ul, ol { margin: 0 0 1em; padding-inline-start: 1.5em; }
li { margin-bottom: .45em; }
.title-page { margin: 3em 0 2em; }
.title-page h1 { font-size: 2.2em; line-height: 1.12; margin-bottom: .5em; }
.subtitle { font-size: 1.1em; line-height: 1.5; opacity: .8; }
.author { margin: 1.75em 0 1em; }
.title-page .description { font-size: .95em; margin: 1em 0; opacity: .82; }
.source-note { font-size: .82em; opacity: .7; }
.source-section li > p { margin: 0; }
.source-section li > p + p { margin-top: .2em; }
.source-section h1 { font-size: 1.75em; }
`;

// Clean single-column reading preview: quiet chrome, generous measure, serif strictly for prose.
export const PREVIEW_CSS = `
@font-face { font-family: "IBM Plex Serif"; src: url(/fonts/IBMPlexSerif-Latin-400.woff2) format("woff2"); font-weight: 400; font-display: swap; }
@font-face { font-family: "IBM Plex Serif"; src: url(/fonts/IBMPlexSerif-Latin-600.woff2) format("woff2"); font-weight: 600; font-display: swap; }
@font-face { font-family: "Allo"; src: url(/fonts/Allo-Friendly-Extended.woff2) format("woff2"); font-weight: 400 700; font-display: swap; unicode-range: U+0100-024F, U+1E00-1EFF; }
@font-face { font-family: "Allo"; src: url(/fonts/Allo-Friendly-Latin.woff2) format("woff2"); font-weight: 400 700; font-display: swap; unicode-range: U+0020-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2190-2199, U+2212, U+2215, U+FEFF, U+FFFD; }
@font-face { font-family: Manrope; src: url(/fonts/Manrope-Extended.woff2) format("woff2"); font-weight: 400 800; font-display: swap; unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF; }
@font-face { font-family: Manrope; src: url(/fonts/Manrope-Latin.woff2) format("woff2"); font-weight: 400 800; font-display: swap; unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; }
* { box-sizing: border-box; }
html { color-scheme: light; background: ${PALIM_PALETTE.previewPaper}; color: ${PALIM_PALETTE.ink}; scroll-behavior: smooth; -webkit-font-smoothing: antialiased; }
body {
  --reader-rule: ${PALIM_PALETTE.line};
  --reader-ui: "Allo", Manrope, -apple-system, BlinkMacSystemFont, sans-serif;
  max-width: 42rem;
  margin: 0 auto;
  padding: 1.5rem clamp(20px, 5vw, 40px) 5rem;
  font: 1.125rem/1.78 "IBM Plex Serif", Manrope, Georgia, serif;
  overflow-wrap: break-word;
}
h1, h2, h3, h4, h5, h6, p, figure, blockquote, pre, ul, ol { margin: 0; }
h1, h2, h3, h4, h5, h6 { font-weight: 600; line-height: 1.25; letter-spacing: -.015em; }
h1 { font-size: clamp(2rem, 5vw, 2.75rem); font-weight: 400; line-height: 1.12; letter-spacing: -.025em; overflow-wrap: anywhere; text-wrap: balance; }
a { color: ${PALIM_PALETTE.accent}; text-decoration: underline; text-decoration-color: #d4d4ce; text-decoration-thickness: 1px; text-underline-offset: .22em; }
a:hover, a:focus-visible { text-decoration-color: currentColor; text-decoration-thickness: 1.5px; }
a:focus-visible, summary:focus-visible, .preview-table:focus-visible { outline: 2px solid ${PALIM_PALETTE.accent}; outline-offset: 4px; }
::selection { background: ${PALIM_PALETTE.accent}; color: ${PALIM_PALETTE.field}; }
strong { font-weight: 600; }
.preview-skip { position: absolute; inset-inline-start: 1rem; top: 1rem; padding: .5rem 1rem; background: white; font-family: var(--reader-ui); z-index: 1; }
.preview-skip:not(:focus) { clip-path: inset(50%); width: 1px; height: 1px; padding: 0; overflow: hidden; }
.preview-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem 1.5rem; padding-bottom: 1.25rem; border-bottom: 1px solid var(--reader-rule); font: 400 .875rem/1.4 var(--reader-ui); color: ${PALIM_PALETTE.muted}; }
.preview-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .25rem 1rem; }
footer.preview-tools { margin-top: 3rem; padding: 1.25rem 0 0; border-bottom: 0; border-top: 1px solid var(--reader-rule); }
.preview-tools a { display: inline-flex; align-items: center; gap: .5rem; min-height: 44px; padding-inline: .625rem; margin-inline: -.625rem; border-radius: 999px; color: inherit; text-decoration: none; }
.preview-tools a:hover, .preview-tools a:focus-visible { background: ${PALIM_PALETTE.inset}; color: ${PALIM_PALETTE.ink}; text-decoration: none; }
.preview-header { display: flex; flex-direction: row-reverse; align-items: flex-start; gap: 1.75rem; padding-block: 2.25rem 1.75rem; }
.preview-cover { flex: none; display: block; width: 6.5rem; height: auto; border: 1px solid var(--reader-rule); border-radius: .375rem; box-shadow: 0 8px 24px -14px rgb(0 0 0 / 16%); }
.preview-heading { flex: 1; min-width: 0; display: grid; gap: .75rem; }
.preview-meta, .chapter-number, .figure-number { font-family: var(--reader-ui); font-size: .8125rem; line-height: 1.5; font-variant-numeric: tabular-nums; color: ${PALIM_PALETTE.muted}; }
.preview-header .subtitle { font-size: 1.125rem; line-height: 1.55; color: ${PALIM_PALETTE.muted}; }
.preview-contents { padding-block: .25rem; border-block: 1px solid var(--reader-rule); font: 400 .875rem/1.5 var(--reader-ui); }
.preview-contents details { min-width: 0; }
.preview-contents summary { display: flex; align-items: center; gap: .75rem; min-height: 44px; color: ${PALIM_PALETTE.ink}; font-weight: 500; list-style: none; cursor: pointer; }
.preview-contents summary::-webkit-details-marker { display: none; }
.preview-contents summary::marker { content: ""; }
.preview-contents summary::after { content: "+" / ""; margin-inline-start: auto; color: ${PALIM_PALETTE.muted}; font-weight: 400; }
.preview-contents details[open] summary::after { content: "−" / ""; }
.preview-contents ol { padding: .25rem 0 .75rem 1.25rem; font-family: "IBM Plex Serif", Manrope, Georgia, serif; font-size: .95rem; }
.preview-contents a { display: flex; align-items: center; min-height: 44px; padding-block: .25rem; overflow-wrap: anywhere; text-decoration: none; }
.preview-contents a:hover { text-decoration: underline; }
@media screen {
  .chapter:focus-visible > .chapter-heading h2 { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: .18em; }
}
main > section { display: grid; gap: 1.125rem; padding-block: 2.25rem; scroll-margin-top: 1.5rem; }
main > section + section { border-top: 1px solid var(--reader-rule); }
main > section > * { min-width: 0; }
.chapter-heading { display: grid; gap: .375rem; margin-bottom: .5rem; }
.chapter-heading h2, .source-section > h2 { font-size: 1.625rem; font-weight: 400; letter-spacing: -.02em; }
main h3 { font-size: 1.2rem; margin-top: .75rem; }
main h4, main h5, main h6 { font-size: 1rem; margin-top: .75rem; }
main > section > figure { display: grid; gap: .75rem; margin-block: 1.25rem; }
figure img { display: block; width: 100%; max-width: 34rem; height: auto; margin: 0; border-radius: .375rem; }
.figure-bars img { max-width: 28rem; }
figcaption { display: grid; gap: .2rem; font-size: .875rem; line-height: 1.6; color: ${PALIM_PALETTE.muted}; font-style: italic; text-align: start; }
.figure-number { font-style: normal; font-weight: 500; color: ${PALIM_PALETTE.ink}; }
.noteref { font-size: .75em; vertical-align: super; line-height: 0; text-decoration: none; padding-inline: .15em; font-style: normal; }
.footnotes { margin-top: 1.75rem; padding-top: 1.25rem; border-top: 1px solid var(--reader-rule); font-size: .875rem; line-height: 1.65; color: ${PALIM_PALETTE.muted}; }
.footnote + .footnote { margin-top: .5rem; }
hr { width: 20%; margin: .75rem auto; border: 0; border-top: 1px solid var(--reader-rule); }
blockquote { margin-block: .5rem; padding-inline-start: 1.25rem; border-inline-start: 1.5px solid #dcdcd6; font-size: 1rem; line-height: 1.75; font-style: italic; color: ${PALIM_PALETTE.inkSoft}; }
blockquote > p + p { margin-block-start: .75em; }
ul, ol { padding-inline-start: 1.5rem; }
li + li { margin-top: .5rem; }
li > p + p { margin-top: .5rem; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; font-size: .875rem; line-height: 1.65; padding: .875rem 1.125rem; border-radius: .5rem; background: ${PALIM_PALETTE.inset}; }
code { font-family: ui-monospace, monospace; font-size: .88em; }
.preview-table { min-width: 0; overflow-x: auto; }
.preview-table table:has(th:nth-child(5)) th { min-width: 6ch; }
table { border-collapse: collapse; width: 100%; font: 400 .875rem/1.6 var(--reader-ui); border-top: 1px solid ${PALIM_PALETTE.ink}; border-bottom: 1px solid ${PALIM_PALETTE.ink}; }
th, td { overflow-wrap: anywhere; padding: .75rem .5rem; border-bottom: 1px solid var(--reader-rule); text-align: start; vertical-align: top; }
th { font-weight: 600; color: ${PALIM_PALETTE.muted}; }
tbody tr:last-child td { border-bottom: 0; }
td { font-variant-numeric: tabular-nums; }
.source-section ol { font-size: .875rem; line-height: 1.7; }
.source-section li + li { margin-top: 1em; }
.source-section li > p + p { margin-top: .2em; }
.source-section a { overflow-wrap: anywhere; }
@media (max-width: 40rem) {
  body { padding-top: 1rem; }
  .preview-header { gap: 1rem; padding-block: 1.75rem 1.25rem; }
  .preview-cover { width: 5rem; }
  main > section { padding-block: 1.75rem; }
  .chapter-heading h2, .source-section > h2 { font-size: 1.45rem; }
}
@page { margin: 18mm; }
@media print {
  :focus-visible { outline: none !important; }
  html { background: white; color: black; }
  body { max-width: none; padding: 0; font-size: 11pt; line-height: 1.55; }
  .preview-skip, .preview-tools, .preview-contents, .preview-cover { display: none; }
  .preview-header { display: block; padding: 0 0 1em; }
  h1 { font-size: 25pt; }
  main > section { padding-block: 1em; }
  .preview-table { overflow: visible; }
  .preview-table table:has(th:nth-child(5)) th { min-width: 0; }
  .preview-table th, .preview-table td { padding: .4em .25em; }
  .chapter-heading, figure, tr { break-inside: avoid; }
  .chapter-heading, h2, h3, h4, h5, h6 { break-after: avoid; }
  p { orphans: 3; widows: 3; }
  figure img { max-height: 55vh; object-fit: contain; object-position: left center; }
  figcaption { margin-top: .5em; text-align: left; justify-content: flex-start; }
}
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
`;
