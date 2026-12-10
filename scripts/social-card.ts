import { writeFile } from 'node:fs/promises';
import { PALIM_FONTS } from '../src/book-styles.js';
import { PALIM_MARK_COLOUR, PALIM_MARK_GRID, palimMark, coverSvg } from '../src/figures.js';
import { rasterize } from '../src/raster.js';
import { escapeXml } from '../src/xml.js';

const sans = escapeXml(PALIM_FONTS.reading);
const ogCard = await rasterize(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="${sans}">
    <defs>
      <radialGradient id="mist-sky" cx="0%" cy="0%" r="82%">
        <stop offset="0%" stop-color="#dfe9f6" stop-opacity="0.78"/>
        <stop offset="65%" stop-color="#dfe9f6" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="mist-sand" cx="100%" cy="0%" r="85%">
        <stop offset="0%" stop-color="#ebdfd0" stop-opacity="0.72"/>
        <stop offset="65%" stop-color="#ebdfd0" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="1200" height="630" fill="#ffffff"/>
    <rect width="1200" height="630" fill="url(#mist-sky)"/>
    <rect width="1200" height="630" fill="url(#mist-sand)"/>
    ${palimMark(96, 82, 1.9, PALIM_MARK_COLOUR)}
    <text x="150" y="114" font-weight="600" font-size="34" letter-spacing="-0.85" fill="#141413">Palim</text>
    <text x="96" y="294" font-weight="400" font-size="82" letter-spacing="-3.2" fill="#141413">Reading, delivered</text>
    <text x="96" y="382" font-weight="400" font-size="82" letter-spacing="-3.2" fill="#141413">to your Kindle</text>
    <text x="96" y="446" font-weight="400" font-size="30" fill="#6f6e69">Agent books &amp; unchanged EPUB or PDF delivery.</text>
    <text x="96" y="544" font-weight="400" font-size="24" fill="#8c8b84">palim.pages.dev</text>
  </svg>`,
);
await writeFile('public/og.png', ogCard);

// The landing page shows a real generated cover, not a drawing of one.
await writeFile(
  'public/images/landing-cover.png',
  await rasterize(
    coverSvg(
      'Durable Objects, Inside Out',
      'Single-threaded state, SQLite storage, and alarm scheduling',
      undefined,
    ),
  ),
);

// Brand files are written from the one drawing in src/figures.ts; never edit them by hand.
const { columns, rows } = PALIM_MARK_GRID;
const lockupMark = `<svg xmlns="http://www.w3.org/2000/svg" width="${columns}" height="${rows}" viewBox="0 0 ${columns} ${rows}">${palimMark(0, 0, 1, PALIM_MARK_COLOUR)}</svg>\n`;
const tile = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#f6f6f3"/>${palimMark(6, 5, 1, PALIM_MARK_COLOUR)}</svg>\n`;
await writeFile('public/icons/mark-boat.svg', lockupMark);
await writeFile('public/mark.svg', tile);
await writeFile('plugins/palim/assets/mark.svg', tile);
