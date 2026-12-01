import { readFile, writeFile } from 'node:fs/promises';
import { PALIM_FONTS } from '../src/book-styles.js';
import { BOAT_COLOUR, BOAT_GRID, boatMark, coverSvg } from '../src/figures.js';
import { rasterize } from '../src/raster.js';
import { escapeXml } from '../src/xml.js';

const display = escapeXml(PALIM_FONTS.display);
// The wordmark is always set at weight 600. The Worker embeds only the regular weight, so the
// card brings its own copy (converted from public/fonts/IBMPlexSerif-Latin-600.woff2, OFL).
const wordmarkFont = new Uint8Array(
  await readFile(new URL('./fonts/IBMPlexSerif-Latin-600.ttf', import.meta.url)),
);
const ogCard = await rasterize(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="${escapeXml(PALIM_FONTS.reading)}">
    <rect width="1200" height="630" fill="#efede5"/>
    <rect x="84" y="88" width="1032" height="454" fill="#f7f5ee" stroke="#ddd9cf"/>
    <g shape-rendering="crispEdges">${boatMark(132, 138, 4, BOAT_COLOUR)}</g>
    <text x="212" y="172" font-family="${display}" font-weight="600" font-size="42" letter-spacing="-0.84" fill="#1a1a18">palim</text>
    <text x="132" y="354" font-family="${display}" font-size="88" letter-spacing="-2.2" fill="#1a1a18">Ship a thing to a Kindle</text>
    <text x="132" y="418" font-size="30" fill="#4e4d47">Illustrated books from your agent, or any EPUB or PDF forwarded unchanged.</text>
    <line x1="132" y1="486" x2="1068" y2="486" stroke="#ddd9cf"/>
    <text x="132" y="522" font-size="24" letter-spacing="0.6" fill="#6c6a62">palim.pages.dev</text>
    <text x="1068" y="522" text-anchor="end" font-size="24" letter-spacing="0.6" fill="#6c6a62">Free · MIT open source</text>
  </svg>`,
  [wordmarkFont],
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
const { columns, rows } = BOAT_GRID;
const lockupBoat = `<svg xmlns="http://www.w3.org/2000/svg" width="${columns * 2}" height="${rows * 2}" viewBox="0 0 ${columns} ${rows}" shape-rendering="crispEdges">${boatMark(0, 0, 1, BOAT_COLOUR)}</svg>\n`;
// A 32-unit paper tile with the device at 1.75 units per cell, centred.
const tile = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#efede5"/><g shape-rendering="crispEdges">${boatMark(2, (32 - rows * 1.75) / 2, 1.75, BOAT_COLOUR)}</g></svg>\n`;
await writeFile('public/icons/mark-boat.svg', lockupBoat);
await writeFile('public/mark.svg', tile);
await writeFile('plugins/palim/assets/mark.svg', tile);
