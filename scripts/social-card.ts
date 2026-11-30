import { readFile, writeFile } from 'node:fs/promises';
import { PALIM_FONTS } from '../src/book-styles.js';
import { BOAT_COLOUR, BOAT_GRID, boatMark, coverSvg } from '../src/figures.js';
import { rasterize } from '../src/raster.js';
import { escapeXml } from '../src/xml.js';

// The card is a crop of the landing scene, so it reuses the scene's own artwork files.
const scene = async (name: string, placement: string) =>
  (await readFile(new URL(`../public/icons/${name}.svg`, import.meta.url), 'utf8')).replace(
    /<svg[^>]*?(viewBox="[^"]+")[^>]*>/,
    `<svg xmlns="http://www.w3.org/2000/svg" $1 ${placement}>`,
  );

const display = escapeXml(PALIM_FONTS.display);
// The wordmark is always set at weight 600. The Worker embeds only the regular weight, so the
// card brings its own copy (converted from public/fonts/IBMPlexSerif-Latin-600.woff2, OFL).
const wordmarkFont = new Uint8Array(
  await readFile(new URL('./fonts/IBMPlexSerif-Latin-600.ttf', import.meta.url)),
);
const ogCard = await rasterize(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="${escapeXml(PALIM_FONTS.reading)}">
    <rect width="1200" height="630" fill="#151514"/>
    <g opacity=".42">${await scene('cloud', 'x="-120" y="-12" width="1440" height="350" preserveAspectRatio="xMidYMin slice"')}</g>
    <g opacity=".5">${await scene('tide', 'x="-120" y="392" width="1440" height="186" preserveAspectRatio="none"')}</g>
    <g shape-rendering="crispEdges">${boatMark(84, 86, 4, BOAT_COLOUR)}</g>
    <text x="164" y="122" font-family="${display}" font-weight="600" font-size="42" letter-spacing="-0.84" fill="#f1efe9">palim</text>
    <text x="84" y="304" font-family="${display}" font-size="92" letter-spacing="-2.3" fill="#f1efe9">Ship a thing to a Kindle</text>
    <text x="84" y="368" font-size="30" fill="#c4c1b8">Illustrated books from your agent, or any EPUB or PDF forwarded unchanged.</text>
    ${await scene('boat', 'x="900" y="388" width="196" height="147"')}
    <text x="84" y="578" font-size="24" letter-spacing="0.6" fill="#9f9c94">palim.pages.dev</text>
    <text x="1116" y="578" text-anchor="end" font-size="24" letter-spacing="0.6" fill="#9f9c94">Free · MIT open source</text>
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
// A 32-unit night tile with the boat at 1.75 units per cell, centred.
const tile = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#151514"/><g shape-rendering="crispEdges">${boatMark(2, (32 - rows * 1.75) / 2, 1.75, BOAT_COLOUR)}</g></svg>\n`;
await writeFile('public/icons/mark-boat.svg', lockupBoat);
await writeFile('public/mark.svg', tile);
await writeFile('plugins/palim/assets/mark.svg', tile);
