export const PALIM_PALETTE = {
  cover: '#161617',
  coverInk: '#ffffff',
  coverSoft: '#c4c4c6',
  previewPaper: '#fcfcfc',
  inset: '#f5f5f5',
  ink: '#141414',
  inkSoft: '#4a4a4c',
  muted: '#636366',
  line: '#e8e8e8',
  field: '#ffffff',
} as const;

export const PALIM_FONTS = {
  reading: 'Manrope, sans-serif',
  mono: '"IBM Plex Mono", monospace',
} as const;

// One copy of each value. Narrow screens can read a row as labelled
// fields while other readers keep the ordinary table and column headers.
const TABLE_REFLOW = `
@media (max-width: 42em) {
  table.wide-data, .wide-data tbody, .wide-data tr { display: block; }
  .wide-data thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); }
  .wide-data tr { padding: .45em 0; page-break-inside: auto; break-inside: auto; }
  .wide-data tr + tr { border-top: 1px solid; }
  .wide-data td { display: block; padding: .35em 0; text-align: start !important; border: 0; page-break-inside: avoid; break-inside: avoid; }
  .wide-data td::before { content: attr(data-label); display: inline-block; box-sizing: border-box; width: 44%; padding-inline-end: 4%; font-size: .9em; font-weight: normal; vertical-align: top; }
  .wide-data td:first-child { font-weight: bold; }
}
@media (max-width: 22em) {
  .wide-data td::before { display: block; width: auto; padding: 0; }
}
`;

// Four type steps double the size. Derive spacing from the same body line.
const typeStep = (steps: number) => Number((2 ** (steps / 4)).toFixed(6));
// Set margins in body-line quarters, then convert to each heading's em.
const headingGap = (quarters: number, steps: number) =>
  Number(((quarters * 0.4) / typeStep(steps)).toFixed(5));
const leading = (line: number) => Number((line / 18).toFixed(6));

const VALUE_ROWS = `
.formula { font: normal ${typeStep(1)}em/1.6 serif; font-variant-numeric: tabular-nums; text-align: center; margin: 1em auto; overflow-wrap: anywhere; break-inside: avoid; }
.fraction { display: inline-block; max-width: 100%; vertical-align: middle; }
.fraction > span { display: block; padding: .12em .35em; }
.fraction > span:first-child { border-bottom: .065em solid; }
.fraction .divide { position: absolute; clip: rect(0,0,0,0); clip-path: inset(50%); width: 1px; height: 1px; padding: 0; overflow: hidden; }
.formula-terms { font-style: normal; margin: .8em 0; padding-inline-start: 1.4em; overflow-wrap: anywhere; }
.formula-terms li + li { margin-top: .4em; }
.value-group dl > div { page-break-inside: avoid; break-inside: avoid; overflow-wrap: anywhere; }
.value-group dd { font-variant-numeric: tabular-nums; }
.measure { display: block; margin-top: .35em; }
.measure span { display: block; border-top: .32em solid; }
@supports (display: grid) {
  .value-group dl > div { display: grid; grid-template-columns: 55% 41%; column-gap: 4%; position: relative; align-items: baseline; }
  .value-group dd { text-align: end; }
  .value-group dl > div:has(.measure) { padding-bottom: .65em; }
  .value-group dl > div:has(.measure) dd { margin-bottom: 0; }
  .value-group dl > div:has(.measure) .measure { position: absolute; inset: auto 0 0; }
}
`;

// Quarter-octave heading scale. EPUB spacing resolves to multiples of .4 body em.
// In the preview, half a line is 16px at 18/32 and 15px at 18/30 on phones.
// EPUB keeps ordinary block flow and zero hardcoded colours so Kindle Light, Sepia and Dark inherit natively.
export const BOOK_CSS = `
body { box-sizing: border-box; max-width: 38em; margin: 0 auto; padding: 0 .65em; font-size: 1em; line-height: 1.6; overflow-wrap: break-word; word-wrap: break-word; }
h1, h2, h3, h4, h5, h6 { line-height: 1.22; text-align: start; font-weight: bold; page-break-after: avoid; break-after: avoid; hyphens: none; text-wrap: balance; overflow-wrap: anywhere; }
h1 { font-size: 2em; margin: 0 0 .8em; }
h2 { font-size: ${typeStep(2)}em; margin: ${headingGap(5, 2)}em 0 ${headingGap(2, 2)}em; }
h3, h4, h5, h6 { font-size: ${typeStep(1)}em; margin: ${headingGap(4, 1)}em 0 ${headingGap(1, 1)}em; }
h4, h5, h6 { font-style: italic; font-size: 1em; margin: 1.6em 0 .4em; }
h5, h6 { font-weight: normal; }
h6 { margin-top: 1.1em; }
p { margin: 0 0 .85em; orphans: 2; widows: 2; }
.chapter > p + p { text-indent: 1.25em; }
.chapter > p { margin-bottom: 0; hyphens: auto; text-wrap: pretty; }
.chapter > p + ol, .chapter > p + ul { margin-top: .85em; }
.chapter > ol > li, .chapter > ul > li { orphans: 2; widows: 2; }
.chapter li::marker { font-weight: bold; }
.chapter > ol > li { padding-inline-start: .3em; }
a { color: inherit; text-decoration: underline; text-underline-offset: .16em; overflow-wrap: anywhere; }
a:focus-visible { outline: .12em solid; outline-offset: .16em; }
img { display: block; max-width: 100%; height: auto; margin: 0 auto; }
.title-page { margin: 3.5em 0 1em; }
.imprint { font: bold .8em/1.5 sans-serif; letter-spacing: .09em; margin: 0 0 1.5em; overflow-wrap: anywhere; page-break-after: avoid; break-after: avoid; }
.title-links { margin: 2em 0 1em; font: .94em/1.5 sans-serif; page-break-inside: avoid; break-inside: avoid; }
.title-links a, .index-links a { display: inline-block; padding: .8em .65em; }
.title-links a:first-child { font-weight: bold; padding-inline-start: 0; }
.title-links a, .index-links a, .chapter-links a { line-height: 1.45; }
.title-page .source-note { font-variant-numeric: tabular-nums; }
.title-page .subtitle { text-wrap: balance; }
@media (max-width: 23em) {
  .title-page { margin-top: 1.6em; }
  .title-page .imprint { margin-bottom: 1em; }
}
.title-page h1 { font-size: ${typeStep(6)}em; line-height: 1.04; margin: 0 0 ${headingGap(2, 5)}em; }
.subtitle { font-size: 1.14em; line-height: 1.4; font-style: italic; margin: 0; max-width: 22em; }
.author { margin: 1.2em 0 0; font-size: .95em; font-weight: bold; }
.title-page .description { font-size: .96em; margin: 1.25em 0 0; max-width: 26em; text-wrap: pretty; }
.source-note, .source-host, .chapter-number, .chapter-end { font-family: sans-serif; font-size: .8em; line-height: 1.45; }
.source-note { margin: .35em 0; }
#toc, .source-section { margin: 2em 0; }
#toc nav > ol, #toc ol ol, #loi ol { list-style-type: none; padding: 0; margin: 0; }
#toc nav > ol > li, #loi li, .source-section li { margin: 0; padding: .7em 0; page-break-inside: avoid; break-inside: avoid; }
#toc nav > ol > li { page-break-inside: auto; break-inside: auto; }
#toc nav > ol > li > a { display: block; line-height: 1.35; page-break-after: avoid; break-after: avoid; }
#toc .ordinal { display: inline-block; min-width: 2.4em; font: normal .8em sans-serif; text-indent: 0; font-variant-numeric: tabular-nums; letter-spacing: .06em; vertical-align: .1em; }
#toc nav > ol > li:not(.front-back) > a { padding-inline-start: 2.2em; text-indent: -2.2em; }
#toc h1, #loi h2, .source-section h1 { line-height: 1.15; margin-bottom: .8em; }
#loi h2 { font-size: ${typeStep(3)}em; }
#loi .legend { text-wrap: pretty; line-height: 1.45; }
#loi .legend span { font-variant-numeric: tabular-nums; }
#toc nav > ol > li > .sections { padding-inline-start: 2.42em; }
#toc .sections .sections { padding-inline-start: .85em; margin: .45em 0 .8em; }
#toc .sections .sections > li > a { font-style: italic; }
#toc .sections a { display: block; padding-block: .35em; font: .875em/1.5 sans-serif; page-break-inside: avoid; }
#toc .sections .sections .sections .sections { padding-inline-start: .45em; }
@media (max-width: 21em) {
  #toc nav > ol > li > .sections { padding-inline-start: 1.25em; }
  #toc .sections .sections { padding-inline-start: .45em; }
}
#toc .sections li { orphans: 2; widows: 2; }
#toc nav > ol > li > a { font-size: 1.1em; font-weight: bold; }
#toc nav > ol > li.front-back > a { font-weight: normal; font-style: italic; }
#toc a, #loi a, .note-return { text-decoration: none; }
#toc ol ol li { margin: .2em 0 0; line-height: 1.45; }
#loi { margin: 1.8em 0; }
#loi li { padding: .85em 0; font-size: .94em; }
#loi a { display: block; }
#loi a:target .legend span { text-decoration: underline; }
#loi a::after { content: ""; display: block; clear: both; }
#toc a:hover, #loi a:hover .legend span, .chapter-end a:hover { text-decoration: underline; }
#loi img { float: left; max-width: 30%; max-height: 6em; }
[dir="rtl"] #loi img { float: right; }
#loi .legend { display: block; margin-inline-start: 35%; text-align: start; }
#loi .legend span, .index-links { display: block; font: bold .85em/1.5 sans-serif; margin-bottom: .35em; }
#toc .index-links { margin: -1em 0 .5em; }
#toc .index-links a, #loi + .index-links a { padding-inline: 0; }
#toc .index-links a { text-decoration: underline; }

@media (max-width: 24em) {
  #loi .legend { margin: 0; }
  #loi img, [dir="rtl"] #loi img { float: none; max-width: 70%; margin-bottom: .85em; }
}
.chapter-heading { margin: 0 0 1.6em; page-break-inside: avoid; break-inside: avoid; page-break-after: avoid; break-after: avoid; }
[dir="rtl"] .chapter-number, [dir="rtl"] .source-host { text-align: right; }
.chapter-number { letter-spacing: .06em; font-variant-numeric: tabular-nums; margin: 0 0 1em; font-weight: bold; }
.opener { display: block; width: 100%; height: auto; margin: 0 0 1.5em; }
.chapter-heading h1 { margin: 0; line-height: 1.16; }
.chapter-end { border-top: 1px solid; padding-top: .65em; page-break-before: avoid; break-before: avoid; margin: 2.25em 0 1em; page-break-inside: avoid; break-inside: avoid; }
.chapter-end a { display: inline-block; padding: .95em 1em; text-decoration: none; }
.chapter-end .next { display: block; padding: .65em 0; font-weight: bold; text-wrap: balance; }
.chapter-links { font-variant-numeric: tabular-nums; }
.chapter-links a { padding-inline: 0; margin-inline-end: 1.4em; text-decoration: underline; }
@media (max-width: 26em) {
  .chapter-heading { margin: 0 0 1.2em; }
  .chapter-heading h1, #toc h1, .source-section h1 { font-size: ${typeStep(3)}em; }
  .title-page h1 { font-size: 2em; }
  .chapter-end { margin-top: 1.6em; }
}
@media (max-width: 20em) {
  .chapter-heading h1, .title-page h1 { font-size: ${typeStep(2)}em; }
  .chapter > p + p { text-indent: .8em; }
  .chapter > p { text-align: start; }
  .chapter h2 { font-size: ${typeStep(1)}em; }
  .chapter h3 { font-size: 1.08em; }
  .chapter ul, .chapter ol { padding-inline-start: 1.2em; }
}
figure { max-width: 32em; margin: 1.75em auto; page-break-inside: avoid; break-inside: avoid; }
.figure-bars img { width: 100%; max-width: 24em; }
figcaption { font-size: .9em; font-style: italic; line-height: 1.5; margin-top: .889em; text-wrap: pretty; text-align: start; page-break-before: avoid; }
.chart-source { display: block; margin-top: .45em; font-style: normal; font-size: .95em; }
.chart-source span { font-weight: bold; margin-inline-end: .25em; }
.values .chart-source { border-top: 1px solid; padding-top: .8em; font-size: .88em; }
.read-values, .values .return a { display: block; padding: .8em 0; font: bold 1em/1.5 sans-serif; }
.values .return { margin-top: 1.6em; border-top: 1px solid; page-break-before: avoid; }
.values .chart-source { line-height: 1.6; }
figure img { page-break-after: avoid; break-after: avoid; }
figure:target .figure-number, .footnote:target .note-return, .noteref:target { text-decoration: underline; }
.footnotes .footnote { page-break-inside: avoid; break-inside: avoid; }
.values { margin: 1.8em 0; text-align: start; }
.values h1 { margin: 0 0 .4em; }
.value-caption { font-style: italic; margin-bottom: 1.5em; }
.value-group { margin-bottom: 1.6em; }
.value-group p { border-bottom: 1px solid; padding-bottom: .4em; font-weight: bold; page-break-after: avoid; }
.value-group dl { margin: 0; }
.value-group dt { font: .92em/1.4 sans-serif; page-break-after: avoid; break-after: avoid; }
.value-group dd { margin: .1em 0 .85em; font-size: 1.12em; font-weight: bold; page-break-before: avoid; overflow-wrap: anywhere; }
${VALUE_ROWS}
.value-group dl > div + div { margin-top: .85em; }
@media (max-width: 22em) {
  .value-group dl > div { display: block; }
  .value-group dd { text-align: start; }
}
.figure-number { font: bold .94em/1.5 sans-serif; margin-inline-end: .35em; }
.noteref { font-size: .75em; vertical-align: super; line-height: 0; text-decoration: none; padding: 0 .12em; }
.footnotes { margin-top: 2.25em; padding-top: 1.15em; border-top: 1px solid; font-size: .9em; line-height: 1.5; }
.footnote { margin: 0 0 .75em; }
.footnote p { margin: 0; }
.note-return { font-weight: bold; padding-inline-end: .25em; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; font-size: .88em; line-height: 1.5; padding: .25em 0; padding-inline-start: .85em; border-inline-start: 2px solid; margin: 1.35em 0; text-align: start; }
code { font-family: monospace; }
blockquote { page-break-inside: avoid; break-inside: avoid; margin: 1.55em .4em; padding-inline-start: 1em; border-inline-start: 2px solid; font-style: italic; text-align: start; }
hr { width: 18%; margin: 1.9em auto; border: 0; border-top: 1px solid; }
blockquote p { margin: 0; }
.chapter blockquote em { font-style: normal; }
blockquote > p + p { margin-top: .75em; }
table { border-collapse: collapse; width: 100%; font-size: .88em; line-height: 1.4; margin: 1.5em 0; border-top: 2px solid; border-bottom: 2px solid; }
tr { page-break-inside: avoid; break-inside: avoid; }
th, td { overflow-wrap: anywhere; padding: .6em .35em; border-bottom: 1px solid; text-align: start; vertical-align: top; }
th { font-weight: bold; border-bottom: 2px solid; }
tbody tr:last-child td { border-bottom: 0; }
${TABLE_REFLOW}
ul, ol { margin: 0 0 1em; padding-inline-start: 1.45em; }
li { margin-bottom: .5em; }
li > ul, li > ol { margin: .5em 0; }
.source-section ol { padding-inline-start: 1.6em; }
.source-section li { padding-inline-start: .35em; }
.source-section li + li { border-top: 1px solid; padding-top: 1.25em; }
.source-section li > p { margin: 0; text-align: start; }
.source-section li > p:nth-child(3) { margin-top: .55em; font-size: .94em; }
.source-host { letter-spacing: .04em; }
.source-section li > p + p { margin-top: .25em; }
.source-section li a { font-weight: bold; }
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
html {
  --reader-rule: #e6e6e6;
  --reader-focus: #75757a;
  --reader-ink: ${PALIM_PALETTE.ink};
  --reader-muted: ${PALIM_PALETTE.muted};
  --reader-soft: ${PALIM_PALETTE.inkSoft};
  --reader-inset: #f3f3f3;
  --reader-sheet: #ffffff;
  color-scheme: light; background: var(--reader-sheet); color: var(--reader-ink); scroll-behavior: smooth; -webkit-font-smoothing: antialiased; }
body {
  --reader-ui: "Allo", Manrope, -apple-system, BlinkMacSystemFont, sans-serif;
  --reader-gutter: clamp(1rem, 5vw, 2.5rem);
  max-width: calc(37rem + 2 * var(--reader-gutter));
  margin: 0 auto;
  padding: 0 var(--reader-gutter) 5rem;
  font: 1.125rem/${leading(32)} "IBM Plex Serif", Manrope, Georgia, serif;
  overflow-wrap: break-word;
}
h1, h2, h3, h4, h5, h6, p, figure, blockquote, pre, ul, ol { margin: 0; }
h1, h2, h3, h4, h5, h6 { font-weight: 600; line-height: 1.25; letter-spacing: -.015em; text-wrap: balance; overflow-wrap: anywhere; }
h1 { font: 500 clamp(2rem, 1.25rem + 3vw, 3rem)/1.08 var(--reader-ui); letter-spacing: -.025em; overflow-wrap: anywhere; text-wrap: balance; }
a { color: var(--reader-ink); text-decoration: underline; text-decoration-color: #b4b4b6; text-decoration-thickness: 1px; text-underline-offset: .22em; }
a:hover, a:focus-visible { text-decoration-color: currentColor; }
a:focus-visible, summary:focus-visible, .preview-table:focus-visible { outline: 2px solid var(--reader-focus); outline-offset: 3px; border-radius: .25rem; }
::selection { background: var(--reader-ink); color: var(--reader-sheet); }
strong { font-weight: 600; }
.preview-skip { position: absolute; inset-inline-start: 1rem; top: 1rem; padding: .5rem 1rem; background: var(--reader-sheet); font-family: var(--reader-ui); z-index: 1; }
.preview-skip:not(:focus) { clip-path: inset(50%); width: 1px; height: 1px; padding: 0; overflow: hidden; }
.preview-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem 1.5rem; padding-bottom: 1.25rem; border-bottom: 1px solid var(--reader-rule); font: 400 .875rem/1.4 var(--reader-ui); color: var(--reader-muted); }
.reading-options, .reading-options [role="radiogroup"] { display: flex; flex-wrap: wrap; align-items: center; }
.reading-options { gap: .5rem; color: var(--reader-soft); }
.reading-options label { position: relative; display: grid; place-items: center; min-width: 44px; min-height: 44px; }
.reading-options input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.reading-options span { display: grid; place-items: center; min-width: 2.25rem; min-height: 2.25rem; padding-inline: .45rem; border-radius: .1875rem; }
.reading-options [role="radiogroup"] span { font: 600 1.05rem "IBM Plex Serif", Georgia, serif; }
.reading-options [value="small"] + span { font-size: .8rem; }
.reading-options [value="large"] + span { font-size: 1.35rem; }
.reading-options label:hover span { background: var(--reader-inset); }
.reading-options input:checked + span { color: var(--reader-ink); background: color-mix(in srgb, var(--reader-focus) 20%, transparent); }
.reading-options input:focus-visible + span { outline: 2px solid var(--reader-focus); outline-offset: 2px; }
@media (forced-colors: active) {
  .reading-options input:checked + span, .figure-tools input:checked + span { border: 2px solid Highlight; }
}
footer.preview-tools { margin-top: 3rem; padding: 1.25rem 0 0; border-bottom: 0; }
.preview-tools a { display: inline-flex; align-items: center; gap: .5rem; min-height: 44px; padding-inline: .625rem; margin-inline: -.625rem; border-radius: .1875rem; color: inherit; text-decoration: none; }
.reader-name { font: 700 1.4rem/1 var(--reader-ui); letter-spacing: -.05em; margin-inline-end: .5rem; }
div.preview-tools svg, .reader-name { color: var(--reader-ink); }
@media (max-width: 30rem) { .reader-name { display: none; } }
.preview-tools a:hover { background: color-mix(in srgb, var(--reader-focus) 12%, transparent); color: var(--reader-ink); text-decoration: none; }
.preview-header { display: flex; flex-direction: row-reverse; align-items: center; gap: 1.75rem; padding-block: 2.25rem 1.75rem; }
.preview-cover { flex: none; display: block; width: clamp(7.25rem, 14vw, 11rem); height: auto; }
.preview-heading { flex: 1; min-width: 0; display: grid; gap: .75rem; }
.preview-meta, .chapter-number, .figure-number { font-family: var(--reader-ui); font-size: .8125rem; line-height: 1.5; font-variant-numeric: tabular-nums; color: var(--reader-muted); }
.preview-header .subtitle { font-size: 1.125rem; line-height: 1.55; color: var(--reader-muted); }
.preview-contents { padding-block: .25rem; font: 400 .875rem/1.5 var(--reader-ui); }
.preview-contents details { min-width: 0; }
.preview-contents summary { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem; min-height: 44px; color: var(--reader-ink); font-weight: 500; list-style: none; cursor: pointer; }
.preview-contents .edition-summary { flex: 1 1 7rem; min-width: 0; color: var(--reader-muted); font-size: .8125rem; font-weight: 400; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.preview-contents summary::-webkit-details-marker { display: none; }
.preview-contents summary::marker { content: ""; }
.preview-contents summary::after { content: "+" / ""; margin-inline-start: auto; color: var(--reader-muted); font-weight: 400; }
.preview-contents details[open] summary::after { content: "−" / ""; }
.preview-contents ol { padding: .25rem 0 .75rem 1.25rem; font-family: "IBM Plex Serif", Manrope, Georgia, serif; font-size: .95rem; }
.preview-contents a { display: flex; align-items: center; min-height: 44px; padding-block: .25rem; overflow-wrap: anywhere; text-decoration: none; }
.preview-contents a:hover { text-decoration: underline; }
@media screen {
  div.preview-tools {
    gap: .25rem .5rem;
    padding-block: .75rem;
    border: 0;
  }
  body:has(.reading-options [value="small"]:checked) { --text-scale: .89; }
  body:has(.reading-options [value="large"]:checked) { --text-scale: 1.25; }
  body:has(#sans:checked) main { font-family: var(--reader-ui); }
  main { font-size: calc(1.125rem * var(--text-scale, 1)); }
  .preview-index ul { list-style: none; padding: 0 0 .5rem; border-top: 1px solid var(--reader-rule); }
  .preview-index ul a { display: grid; gap: .25rem; padding-block: .8rem; }
  .preview-index ul span:first-child, .source-host { font: 500 .8125rem/1.5 var(--reader-ui); color: var(--reader-muted); overflow-wrap: anywhere; }
  .preview-index ul span:last-child { overflow-wrap:anywhere; text-wrap:pretty; }
  .preview-contents ol { padding-inline: 1.5rem 0; }
  .preview-contents ol.sections { list-style: none; padding: 0 0 .55rem; }
  .preview-contents .sections a { min-height: 44px; font: 400 .84rem/1.5 var(--reader-ui); color: var(--reader-soft); }
  .preview-contents .sections li + li { border-top: none; }
  .preview-contents .sections .sections { padding-inline-start: .75rem; padding-bottom: 0; border-inline-start: 1px solid var(--reader-rule); }
  .preview-contents .sections .sections a { font-style: italic; }
  .preview-contents ol > li:has(> ol.sections) > a { font-weight: 600; }
  .preview-contents .sections .sections .sections { padding-inline-start: .45rem; }
  main [id*="-section-"] { scroll-margin-top: 2rem; }
  main [id*="-section-"]:target { text-decoration: underline; text-underline-offset: .2em; text-decoration-thickness: 1px; }
  .preview-index ol > li > a:hover, .preview-index ul a:hover { text-decoration: underline; text-underline-offset: .2em; }
  .preview-contents li::marker { color: var(--reader-muted); font: .8rem var(--reader-ui); }
  .preview-contents li + li { margin: 0; border-top: 1px solid var(--reader-rule); }
  .preview-tools a { color: var(--reader-soft); font-weight: 500; }
  .preview-tools a::after { content: "↗" / ""; }
  @media (max-width: 22rem) { div.preview-tools a::after { content: none; } }
  footer.preview-tools a::after { content: "↑" / ""; }
  .chapter:focus-visible > .chapter-heading h2 { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: .18em; }
}
main > section { display: grid; gap: .5lh; padding-block: 1.25lh; scroll-margin-top: 1.5rem; }
.turn { display: flex; flex-wrap: wrap; align-items: baseline; gap: .25rem 1rem; margin-top: 1.5rem; padding: 1rem 0; border-block: 1px solid var(--reader-rule); font: 400 .875rem/1.4 var(--reader-ui); color: var(--reader-muted); text-decoration: none; }
.turn strong { flex: 1 1 12rem; order: -1; font: 500 1.375rem/1.3 var(--reader-ui); letter-spacing: -.025em; color: var(--reader-ink); }
.turn::after { content: "→" / ""; color: var(--reader-ink); }
[dir="rtl"] .turn::after { content: "←" / ""; }
main > section > * { min-width: 0; }
.chapter > p, figcaption { text-wrap: pretty; orphans: 2; widows: 2; }
.chapter > p { hyphens: auto; }
.chapter-heading { display: grid; gap: .375rem; margin-bottom: .5rem; }
.opener { display: block; width: 100%; height: auto; margin-bottom: 1.25rem; fill: var(--reader-ink); shape-rendering: crispEdges; }
.chapter-heading h2, .source-section > h2 { font: 600 ${typeStep(3)}em/1.2 "IBM Plex Serif", Georgia, serif; letter-spacing: -.02em; }
main h3 { font-size: ${typeStep(1)}em; margin-top: .75em; }
main h4, main h5, main h6 { font-size: 1em; margin-top: .75em; }
figure { min-width: 0; margin-block: .75rem 1.25rem; scroll-margin-block: 1.5rem; }
.figure-tools { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .5rem; padding-bottom: .5rem; }
.figure-tools .figure-number { display: inline-flex; align-items: center; min-height: 44px; text-underline-offset: .22em; }
.preview-index ul a:target { box-shadow: inset 0 -2px var(--reader-ink); }
.figure-tools label { position: relative; display: flex; align-items: center; min-height: 44px; font: 500 .875rem/1.4 var(--reader-ui); }
.figure-tools input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.figure-tools label span { padding: .35rem .75rem; border-radius: .1875rem; background: var(--reader-inset); }
.figure-tools label span::before { content: "+" / ""; margin-inline-end: .4rem; }
.figure-tools input:checked + span { background: color-mix(in srgb, var(--reader-ink) 12%, transparent); }
.figure-tools input:checked + span::before { content: "✓" / ""; }
.figure-tools input:focus-visible + span, .figure-view:focus-visible { outline: 2px solid var(--reader-focus); outline-offset: 3px; }
.figure-view { overflow: auto; overscroll-behavior-inline: contain; border-radius: 0; }
figure img { display: block; width: 100%; max-width: 34rem; height: auto; border-radius: 0; }
.figure-bars img { max-width: 28rem; }
/* Plates are drawn on white; let the page show through instead of boxing them. */
@media (prefers-color-scheme: light) { figure img { mix-blend-mode: multiply; } }
@media screen {
  figure:has(.figure-tools input:checked) .figure-view { max-height: 65dvh; box-shadow: 0 0 0 1px var(--reader-rule); }
  figure:has(.figure-tools input:checked) img { width: 200%; max-width: none; }
  figure:focus-visible, .footnote:focus-visible { outline: 2px solid var(--reader-soft); outline-offset: .4rem; border-radius: .4rem; }
  figure:target .figure-number { font-weight: 600; color: var(--reader-ink); }
}
figcaption .chart-source { display: block; margin-top: .55rem; font: 400 .94em/1.6 var(--reader-ui); }
.chart-source span { font-weight: 600; margin-inline-end: .2rem; }
figcaption .values { border-top: 1px solid var(--reader-rule); font: 400 1em/1.5 var(--reader-ui); color: var(--reader-ink); margin-top: .55rem; }
.values summary { display: flex; align-items: center; gap: .6em; min-height: 44px; cursor: pointer; list-style: none; font-weight: 500; }
.values summary::-webkit-details-marker { display:none; }
.values summary::before { content: "+" / ""; font-size: 1.2em; }
.values[open] summary::before { content: "−" / ""; }
.values .value-group { margin-bottom: 1em; padding: .35em .85em; border-radius: .1875rem; background: var(--reader-inset); }
.value-group p { padding: .65em 0; border-bottom: 1px solid var(--reader-rule); font-weight: 600; }
${VALUE_ROWS}
.value-group dl { margin: .7em 0; }
.value-group dl > div + div { margin-top: .75em; }
.measure { background: var(--reader-rule); border-radius: .15em; overflow: hidden; }
.measure span { border-radius: inherit; }
.value-group dl > div:has(.measure) { grid-template-columns: 65% 31%; }
.value-group dt { color: var(--reader-soft); }
.value-group dd { margin: 0; font-weight: 600; }
@media (max-width: 24rem) {
  .value-group dl > div:not(:has(.measure)) { display: block; }
  .value-group dl > div:not(:has(.measure)) dd { text-align: start; }
}
figcaption { margin-top: .75rem; font-size: .875em; line-height: 1.6; color: var(--reader-soft); font-style: italic; text-align: start; }
.figure-number { font-weight: 500; letter-spacing: .04em; color: var(--reader-soft); }
.noteref { font: 600 .72em/0 var(--reader-ui); vertical-align: super; text-decoration: underline; padding-inline: .18em; scroll-margin-block: 30vh; }
.footnotes { margin-top: 1rem; padding-top: 1rem; border-top: 1px solid var(--reader-rule); font-size: calc(.9rem * var(--text-scale, 1)); line-height: 1.65; color: var(--reader-soft); }
.footnote { padding: .65rem 0; scroll-margin-block: 25vh; }
.note-return { display: inline-block; font: 600 .9em/1.6 var(--reader-ui); padding-inline-end: .35em; }
.note-return::after { content: " ↩" / ""; }
.footnote:target, .noteref:target { background: var(--reader-inset); box-shadow: 0 0 0 .25em var(--reader-inset); border-radius: .2rem; }
hr { width: 20%; margin: .75rem auto; border: 0; border-top: 1px solid var(--reader-rule); }
blockquote { margin-block: .5rem; padding-inline-start: 1.25rem; border-inline-start: 2px solid var(--reader-rule); font-size: calc(1rem * var(--text-scale, 1)); line-height: 1.75; font-style: italic; color: var(--reader-soft); }
blockquote > p + p { margin-block-start: .75em; }
.chapter blockquote em { font-style: normal; }
.chapter li::marker { color: var(--reader-soft); font-weight: 600; }
.chapter > ol > li { padding-inline-start: .4em; }
ul, ol { padding-inline-start: 1.5rem; }
li + li { margin-top: .5rem; }
li > p + p { margin-top: .5rem; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; font-size: calc(.875rem * var(--text-scale, 1)); line-height: 1.65; padding: .875rem 1.125rem; border-radius: .1875rem; background: var(--reader-inset); }
code { font-family: ui-monospace, monospace; font-size: .88em; }
.preview-table { min-width: 0; overflow-x: auto; }
.preview-table table:has(th:nth-child(5)) th { min-width: 6ch; }
table { border-collapse: collapse; width: 100%; font: 400 calc(.875rem * var(--text-scale, 1))/1.6 var(--reader-ui); border-top: 1px solid var(--reader-ink); border-bottom: 1px solid var(--reader-ink); }
th, td { overflow-wrap: anywhere; padding: .75rem .5rem; border-bottom: 1px solid var(--reader-rule); text-align: start; vertical-align: top; }
th { font-weight: 600; color: var(--reader-muted); }
tbody tr:last-child td { border-bottom: 0; }
${TABLE_REFLOW}
td { font-variant-numeric: tabular-nums; }
.source-section ol { font-size: calc(.875rem * var(--text-scale, 1)); line-height: 1.7; }
.source-section li + li { margin-top: 1.25em; border-top: 1px solid var(--reader-rule); padding-top: 1.25em; }
.source-section li::marker { color: var(--reader-muted); font: .875rem var(--reader-ui); }
.source-section li { color: var(--reader-soft); }
.source-section a { font-size: 1.15em; font-weight: 600; overflow-wrap: anywhere; }
.source-host { text-align: start; }
.source-section li > p + p { margin-top: .2em; }
@media (max-width: 40rem) {
  body { line-height: ${leading(30)}; }
  .preview-tools a { padding-inline: .25rem; margin-inline: -.25rem; gap: .3rem; }
  .reading-options { gap: .125rem; }
  .preview-header { gap: 1rem; padding-block: 1.75rem 1.25rem; }
  .preview-cover { width: clamp(3.5rem, 18vw, 5rem); }
  .preview-header { align-items: flex-start; }
  .chapter-heading h2, .source-section > h2 { font-size: ${typeStep(2)}em; }
}
@container reader (width < 19rem) {
  .preview-header { flex-direction: column; }
  .preview-cover { width: 3rem; }
  .reading-options, .reading-options [role="radiogroup"] { min-width: 0; }
}
@media screen and (prefers-color-scheme: dark) {
  html {
    color-scheme: dark;
    --reader-focus: #a0a0a5;
    --reader-ink: #f4f4f4;
    --reader-soft: #d2d2d4;
    --reader-muted: #a9a9ad;
    --reader-rule: #353537;
    --reader-inset: #262628;
    --reader-sheet: #131314;
    background: var(--reader-sheet);
  }
  figure img { background: white; }
  .preview-cover { outline: 1px solid rgb(255 255 255 / 14%); }
  a { text-decoration-color: #7c7c80; }
}
@media screen {
  html { container: reader / inline-size; }
}
@media screen and (min-height: 30rem) {
@container reader (min-width: 80rem) {
  .preview-contents {
    position: sticky;
    top: 2rem;
    width: 14rem;
    height: 0;
    margin-inline-start: -20rem;
    padding: 0;
    border: 0;
  }
  .preview-contents details {
    background: var(--reader-sheet);
    border-block: 1px solid var(--reader-rule);
    padding-block: .25rem;
  }
  .preview-index {
    max-height: calc(100svh - 9rem);
    overflow-y: auto;
    padding-inline-end: .5rem;
    overscroll-behavior: contain;
  }
  .preview-contents .edition-summary { display: none; }
  .preview-contents summary { justify-content: space-between; }
  /* The margin has room for the list, so it is simply there: nothing to open. */
  @supports selector(::details-content) {
    .preview-contents summary { pointer-events: none; interactivity: inert; color: var(--reader-muted); }
    .preview-contents summary::after { display: none; }
    .preview-contents details { border: 0; }
    .preview-contents details::details-content { content-visibility: visible; block-size: auto; }
  }
  /* One line is marked: the part on screen. Everything else is equal and quiet. */
  .preview-index > ol { scroll-target-group: auto; font-family: var(--reader-ui); font-size: .875rem; }
  .preview-contents ol > li > a, .preview-contents ol > li:has(> ol.sections) > a, .preview-contents .sections a { min-height: 0; padding-block: .3rem; font-weight: 400; color: var(--reader-muted); }
  .preview-contents ol > li > a:hover, .preview-contents .sections a:hover, .preview-contents ol a:target-current { color: var(--reader-ink); text-decoration: none; }
  .preview-contents ol a:target-current { font-weight: 600; }
  .preview-contents li + li, .preview-contents .sections li + li { border-top: 0; }
  .preview-contents .preview-index > ol > li + li { margin-top: .5rem; }
  .preview-contents ol { padding-inline-start: 1.25rem; }
  .preview-contents ol.sections { padding: 0; }
  .preview-index ul { margin-top: .75rem; padding-top: .75rem; }
  .preview-index ul a { gap: 0; padding-block: .3rem; color: var(--reader-muted); }
  .preview-index ul a:target { color: var(--reader-ink); }
  .preview-index ul span:last-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .preview-contents a:focus-visible { outline-offset: -2px; }
  .preview-contents a { padding: .6rem .2rem; line-height: 1.35; }
  .preview-header { border-bottom: 1px solid var(--reader-rule); }
}
}
@media screen and (prefers-reduced-motion: no-preference) {
  html { interpolate-size: allow-keywords; }
  details::details-content { block-size: 0; overflow: clip; overflow-clip-margin: .5rem; transition: block-size 240ms cubic-bezier(.2, .7, .2, 1), content-visibility 240ms allow-discrete; }
  details[open]::details-content { block-size: auto; }
  .turn::after { transition: translate 240ms cubic-bezier(.2, .7, .2, 1); }
  .turn:hover::after { translate: .375rem; }
  [dir="rtl"] .turn:hover::after { translate: -.375rem; }
}
@supports (animation-timeline: scroll()) {
  @media screen and (prefers-reduced-motion: no-preference) {
    @keyframes reading-progress { from { transform: scaleX(0); } to { transform: scaleX(1); } }
    body::before {
      content: "";
      position: fixed;
      inset: 0 0 auto;
      height: 3px;
      background: var(--reader-ink);
      transform-origin: left;
      animation: reading-progress linear both;
      animation-timeline: scroll(root block);
      pointer-events: none;
      z-index: 1;
    }
    [dir="rtl"] body::before { transform-origin: right; }
  }
}
@page { margin: 18mm; }
@media print {
  :focus-visible { outline: none !important; }
  html { background: white; color: black; }
  body { max-width: none; padding: 0; font-size: 11pt; line-height: 1.55; }
  .preview-skip, .preview-tools, .preview-contents, .preview-cover, .turn { display: none; }
  .preview-header { display: block; padding: 0 0 1em; }
  h1 { font-size: 25pt; }
  main > section { padding-block: 1em; }
  .figure-tools label, .note-return::after, .values summary { display: none; }
  .figure-view, .preview-table { overflow: visible; }
  .preview-table table:has(th:nth-child(5)) th { min-width: 0; }
  .preview-table th, .preview-table td { padding: .4em .25em; }
  .chapter-heading, figure, tr { break-inside: avoid; }
  .chapter-heading, h2, h3, h4, h5, h6 { break-after: avoid; }
  p { orphans: 3; widows: 3; }
  .source-section li { break-inside: avoid; }
  figure img { max-height: 55vh; object-fit: contain; object-position: left center; }
  figcaption { margin-top: .5em; text-align: left; justify-content: flex-start; }
}
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
`;
