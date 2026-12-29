import JSZip from 'jszip';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { buildBook } from '../src/book.js';
import { rasterize } from '../src/raster.js';
import { escapeXml } from '../src/xml.js';

const rawManuscript = await readFile(
  new URL('../examples/first-edition.json', import.meta.url),
  'utf8',
);
const manuscript: unknown = JSON.parse(rawManuscript);
const illustrations = new Map<string, { bytes: Uint8Array; type: 'image/png' }>();
for (const [id, name] of [
  ['00000000-0000-4000-8000-000000000001', 'exposure-trade'],
  ['00000000-0000-4000-8000-000000000002', 'moving-leaf'],
] as const) {
  const svg = await readFile(new URL(`../examples/assets/${name}.svg`, import.meta.url), 'utf8');
  illustrations.set(id, { bytes: await rasterize(svg), type: 'image/png' });
}
const book = await buildBook(manuscript, illustrations, new Date('2026-10-25T00:00:00Z'));
// The storefront uses the exact plates readers get in the download.
const edition = await JSZip.loadAsync(book.bytes);
await mkdir('public/images/sample', { recursive: true });
for (const plate of [
  'fig-shutter-times',
  'fig-light-path',
  'fig-moving-leaf',
  'opener-1',
  'opener-2',
  'opener-3',
]) {
  await writeFile(
    `public/images/sample/${plate.replace('fig-', '')}.png`,
    await edition.file(`EPUB/${plate}.png`)!.async('nodebuffer'),
  );
}
let localPreview = book.preview
  .replace('href="/app#files-panel"', 'href="palim-sample.epub"')
  .replace('Open Shelf</a>', 'Download EPUB</a>');
// The local reading edition opens without a server or network, including its reading font.
for (const [license, fonts] of [
  ['Manrope-OFL', ['Manrope-Latin', 'Manrope-Extended']],
  ['Allo-OFL', ['Allo-Friendly-Latin', 'Allo-Friendly-Extended']],
  ['IBMPlexSansSerif-OFL', ['IBMPlexSerif-Latin-400', 'IBMPlexSerif-Latin-600']],
] as const) {
  for (const font of fonts) {
    const bytes = await readFile(new URL(`../public/fonts/${font}.woff2`, import.meta.url));
    localPreview = localPreview.replaceAll(
      `/fonts/${font}.woff2`,
      `data:font/woff2;base64,${bytes.toString('base64')}`,
    );
  }
  const notice = await readFile(new URL(`../public/fonts/${license}.txt`, import.meta.url), 'utf8');
  localPreview = localPreview.replace(
    '</head>',
    `<meta name="${license}" content="${escapeXml(notice)}"/></head>`,
  );
}
await mkdir('artifacts', { recursive: true });
await Promise.all([
  writeFile('artifacts/palim-sample.epub', book.bytes),
  writeFile('public/sample.epub', book.bytes),
  writeFile('public/images/landing-cover.png', book.cover),
  writeFile('artifacts/palim-sample.html', localPreview),
  writeFile('artifacts/manuscript.json', book.source),
]);
console.log(
  JSON.stringify(
    {
      file: 'artifacts/palim-sample.epub',
      bytes: book.bytes.length,
      sha256: book.hash,
      wordCount: book.wordCount,
      warnings: book.warnings,
    },
    null,
    2,
  ),
);
