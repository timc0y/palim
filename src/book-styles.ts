export const PALIM_PALETTE = {
  paper: '#eeeeea',
  coverPaper: '#f9f8f4',
  previewPaper: '#f7f5ee',
  surface: '#f8f8f4',
  inset: '#e8e7e2',
  ink: '#1a1a18',
  inkSoft: '#52524c',
  muted: '#6c6c66',
  accent: '#1a1a18',
  accentDeep: '#111210',
  screen: '#d8d8d2',
  line: '#d6d5ce',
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

// Every preview section uses the same label column, gutter and reading column.
export const PREVIEW_CSS = `
@font-face { font-family: "IBM Plex Serif"; src: url(/fonts/IBMPlexSerif-Latin-400.woff2) format("woff2"); font-weight: 400; font-display: swap; }
@font-face { font-family: "IBM Plex Serif"; src: url(/fonts/IBMPlexSerif-Latin-600.woff2) format("woff2"); font-weight: 600; font-display: swap; }
@font-face { font-family: Manrope; src: url(/fonts/Manrope-Extended.woff2) format("woff2"); font-weight: 400 800; font-display: swap; unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF; }
@font-face { font-family: Manrope; src: url(/fonts/Manrope-Latin.woff2) format("woff2"); font-weight: 400 800; font-display: swap; unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; }
* { box-sizing: border-box; }
html { color-scheme: light; background: ${PALIM_PALETTE.previewPaper}; color: ${PALIM_PALETTE.ink}; scroll-behavior: smooth; }
body {
  --reader-columns: 4.5rem minmax(0, 1fr);
  --reader-content: 2;
  --reader-gap: 2rem;
  --reader-rule: ${PALIM_PALETTE.line};
  max-width: 52rem;
  margin: 0 auto;
  padding: 1.5rem clamp(24px, 4vw, 48px) 4rem;
  font: 1.125rem/1.7 "IBM Plex Serif", Manrope, Georgia, serif;
  overflow-wrap: break-word;
}
h1, h2, h3, h4, h5, h6, p, figure, blockquote, pre, ul, ol { margin: 0; }
h1, h2, h3, h4, h5, h6 { font-weight: 600; line-height: 1.25; letter-spacing: -.01em; }
h1 { font-size: 3rem; font-weight: 400; line-height: 1.1; letter-spacing: -.02em; overflow-wrap: anywhere; }
a { color: ${PALIM_PALETTE.accent}; text-decoration: underline; text-decoration-color: var(--reader-rule); text-decoration-thickness: 1px; text-underline-offset: .22em; }
a:hover, a:focus-visible { text-decoration-color: currentColor; text-decoration-thickness: 1.5px; }
a:focus-visible, summary:focus-visible, .preview-table:focus-visible { outline: 2px solid ${PALIM_PALETTE.accent}; outline-offset: 4px; }
::selection { background: ${PALIM_PALETTE.accent}; color: ${PALIM_PALETTE.field}; }
strong { font-weight: 600; }
.preview-skip { position: absolute; inset-inline-start: 1rem; top: 1rem; padding: .5rem 1rem; background: white; z-index: 1; }
.preview-skip:not(:focus) { clip-path: inset(50%); width: 1px; height: 1px; padding: 0; overflow: hidden; }
.preview-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem 1.5rem; padding-bottom: 1rem; border-bottom: 1px solid var(--reader-rule); font-size: .875rem; line-height: 1.5; }
.preview-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem 1.25rem; }
footer.preview-tools { margin-top: 2rem; padding: .5rem 0 0; border-bottom: 0; border-top: 1px solid var(--reader-rule); }
.preview-tools a { display: inline-flex; align-items: center; gap: .5rem; min-height: 44px; padding-inline: .5rem; margin-inline: -.5rem; border-radius: .375rem; color: inherit; text-decoration: none; }
.preview-tools a:hover, .preview-tools a:focus-visible { background: ${PALIM_PALETTE.inset}; color: ${PALIM_PALETTE.accent}; text-decoration: underline; text-decoration-thickness: 1px; }
.preview-header, .preview-contents, main > section, .chapter-heading, figure, figcaption { display: grid; grid-template-columns: var(--reader-columns); column-gap: var(--reader-gap); }
.preview-header { padding-block: 2.5rem 2rem; }
.preview-cover { grid-column: 1; align-self: start; display: block; width: 100%; height: auto; border: 1px solid var(--reader-rule); box-shadow: .1875rem .25rem 0 rgb(0 0 0 / 6%); }
.preview-heading { grid-column: var(--reader-content); min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; }
.preview-meta, .chapter-number, .figure-number { font-family: ui-monospace, monospace; font-size: .8125rem; line-height: 1.5; font-variant-numeric: tabular-nums; color: ${PALIM_PALETTE.muted}; }
.preview-header .subtitle { font-size: 1.125rem; line-height: 1.6; color: ${PALIM_PALETTE.muted}; }
.preview-contents { padding-block: .5rem; border-block: 1px solid var(--reader-rule); font-size: .875rem; }
.preview-contents details { grid-column: var(--reader-content); min-width: 0; }
.preview-contents summary { display: flex; align-items: center; gap: .75rem; min-height: 44px; list-style: none; cursor: pointer; }
.preview-contents summary::-webkit-details-marker { display: none; }
.preview-contents summary::marker { content: ""; }
.preview-contents summary::after { content: "+" / ""; margin-inline-start: auto; }
.preview-contents details[open] summary::after { content: "−" / ""; }
.preview-contents ol { padding-block: .5rem; padding-inline: 1.5rem 0; }
.preview-contents a { display: flex; align-items: center; min-height: 44px; padding-block: .5rem; overflow-wrap: anywhere; }
@media screen {
  .chapter:focus-visible > .chapter-heading h2 { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: .18em; }
}
main > section { row-gap: 1rem; padding-block: 3rem; scroll-margin-top: 1.5rem; }
main > section + section { border-top: 1px solid var(--reader-rule); }
main > section > * { grid-column: var(--reader-content); min-width: 0; }
main > section > .chapter-heading { grid-column: 1 / -1; margin-bottom: .5rem; align-items: start; }
[dir="rtl"] .chapter-number, [dir="rtl"] .figure-number { text-align: right; }
.chapter-number { padding-top: .5rem; }
.chapter-heading h2, .source-section > h2 { grid-column: var(--reader-content); font-size: 1.75rem; }
main h3 { font-size: 1.25rem; margin-top: 1rem; }
main h4, main h5, main h6 { font-size: 1rem; margin-top: 1rem; }
main > section > figure { grid-column: 1 / -1; row-gap: 1rem; margin-block: 1rem; }
figure img { grid-column: var(--reader-content); display: block; width: 100%; max-width: 32rem; height: auto; margin: 0; }
.figure-bars img { width: 100%; max-width: 26rem; }
figcaption { grid-column: 1 / -1; font-size: .875rem; line-height: 1.6; color: ${PALIM_PALETTE.muted}; font-style: italic; }
.figure-number { padding-top: .125rem; font-style: normal; }
.caption-text { grid-column: var(--reader-content); }
.noteref { font-size: .75em; vertical-align: super; line-height: 0; text-decoration: none; padding-inline: .15em; font-style: normal; }
.footnotes { margin-top: 1.5rem; padding-top: 1rem; border-top: 1px solid var(--reader-rule); font-size: .875rem; line-height: 1.6; color: ${PALIM_PALETTE.muted}; }
.footnote + .footnote { margin-top: .5rem; }
hr { width: 25%; margin: .5rem auto; border: 0; border-top: 1px solid var(--reader-rule); }
blockquote { margin-top: .5rem; padding-inline-start: 1.25rem; font-size: 1rem; line-height: 1.7; font-style: italic; color: ${PALIM_PALETTE.inkSoft}; }
blockquote > p + p { margin-block-start: .75em; }
ul, ol { padding-inline-start: 1.5rem; }
li + li { margin-top: .5rem; }
li > p + p { margin-top: .5rem; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; font-size: .875rem; line-height: 1.6; padding: .25rem 0 .25rem 1.25rem; }
code { font-family: ui-monospace, monospace; }
.preview-table { min-width: 0; overflow-x: auto; }
.preview-table table:has(th:nth-child(5)) th { min-width: 6ch; }
table { border-collapse: collapse; width: 100%; font-size: .875rem; line-height: 1.6; border-top: 1px solid var(--reader-rule); border-bottom: 1px solid var(--reader-rule); }
th, td { overflow-wrap: anywhere; padding: .75rem .5rem; border-bottom: 1px solid var(--reader-rule); text-align: start; vertical-align: top; }
th { font-weight: 600; color: ${PALIM_PALETTE.muted}; }
tbody tr:last-child td { border-bottom: 0; }
td { font-variant-numeric: tabular-nums; }
.source-section ol { font-size: .875rem; line-height: 1.7; }
.source-section li + li { margin-top: 1em; }
.source-section li > p + p { margin-top: .2em; }
.source-section a { overflow-wrap: anywhere; }
@media (max-width: 40rem) {
  body { --reader-columns: minmax(0, 1fr); --reader-content: 1; --reader-gap: 0; padding-top: 1rem; }
  h1 { font-size: 2.25rem; }
  .preview-header { display: flex; flex-direction: row-reverse; align-items: flex-start; gap: 1rem; padding-top: 2rem; }
  .preview-cover { flex: none; width: 5.5rem; }
  .preview-heading { flex: 1; }
  main > section { padding-block: 2rem; }
  .chapter-heading { row-gap: .5rem; }
  .chapter-number { padding: 0; }
  .chapter-heading h2, .source-section > h2 { font-size: 1.5rem; }
  figcaption { row-gap: .5rem; }
  .figure-number { padding: 0; }
}
@page { margin: 18mm; }
@media print {
  :focus-visible { outline: none !important; }
  html { background: white; color: black; }
  body { max-width: none; padding: 0; font-size: 11pt; line-height: 1.5; }
  .preview-skip, .preview-tools, .preview-contents, .preview-cover { display: none; }
  .preview-header, .preview-heading, main > section, .chapter-heading, figure, figcaption { display: block; }
  .preview-header { padding: 0 0 1em; }
  h1 { font-size: 25pt; }
  main > section { padding-block: 1em; }
  main p + p, main > section > :not(:first-child) { margin-top: .65em; }
  .preview-table { overflow: visible; }
  .preview-table table:has(th:nth-child(5)) th { min-width: 0; }
  .preview-table th, .preview-table td { padding: .4em .25em; }
  .chapter-heading, figure, tr { break-inside: avoid; }
  .chapter-heading, h2, h3, h4, h5, h6 { break-after: avoid; }
  p { orphans: 3; widows: 3; }
  figure img { max-height: 55vh; object-fit: contain; object-position: left center; }
  figcaption { margin-top: .5em; }
}
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
`;
