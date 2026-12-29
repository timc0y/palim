import { mkdir, writeFile } from 'node:fs/promises';
import { PALIM_FONTS, PALIM_PALETTE } from '../src/book-styles.js';
import { PALIM_MARK_COLOUR, PALIM_MARK_GRID, palimMark, coverSvg } from '../src/figures.js';
import { rasterize } from '../src/raster.js';
import { escapeXml } from '../src/xml.js';

const sans = escapeXml(PALIM_FONTS.reading);
const cover = coverSvg('One stop of light', 'A field guide to shutter speed and exposure', 'Palim')
  .replace('<svg ', '<svg x="742" y="78" ')
  .replace('width="1200" height="1600"', 'width="402" height="536"');
const ogCard = await rasterize(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="${sans}">
    <rect width="1200" height="630" fill="#f1f1f1"/>
    ${palimMark(62, 58, 1.7, PALIM_MARK_COLOUR)}
    <g fill="${PALIM_PALETTE.ink}" font-weight="600">
      <text x="106" y="88" font-size="33" letter-spacing="-1">Palim</text>
      <g font-size="132" letter-spacing="-6">
        <text x="56" y="432">Chat</text>
        <text x="56" y="566">to book.</text>
      </g>
    </g>
    ${cover}
  </svg>`,
);
await writeFile('public/og.png', ogCard);

// The cover the homepage opens with, from the same code every book uses.
await mkdir('public/images/covers', { recursive: true });
await writeFile(
  'public/images/covers/winter.png',
  await rasterize(coverSvg('The long winter', undefined, undefined)),
);

// Brand files are written from the one drawing in src/figures.ts; never edit them by hand.
const { columns, rows } = PALIM_MARK_GRID;
const lockupMark = `<svg xmlns="http://www.w3.org/2000/svg" width="${columns}" height="${rows}" viewBox="0 0 ${columns} ${rows}">${palimMark(0, 0, 1, PALIM_MARK_COLOUR)}</svg>\n`;
const tile = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#f1f1f1"/>${palimMark(6, 5, 1, PALIM_MARK_COLOUR)}</svg>\n`;
await writeFile('public/icons/folio.svg', lockupMark);
await writeFile('public/mark.svg', tile);
await writeFile('plugins/palim/assets/mark.svg', tile);
