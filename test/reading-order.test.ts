import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { buildBook } from '../src/book.js';
import { openerTurns } from '../public/cover-art.js';

const table = (cell: unknown) => ({
  kind: 'table',
  id: 'kept',
  alt: 'How long each thing is kept.',
  caption: 'Palim\'s "own" limits.',
  columns: [{ label: 'What' }, { label: 'Kept for', align: 'right' }],
  rows: [{ cells: ['Files & previews', cell] }],
});
const bars = {
  kind: 'bars',
  id: 'bars',
  alt: 'One bar.',
  caption: 'One bar.',
  source: 'Synthetic test data',
  unit: 'Count',
  data: [{ label: 'A', value: 1 }],
};
const manuscript = (extra: object = {}) => ({
  title: 'Reader\'s "guide"',
  language: 'en-GB',
  chapters: [
    { title: 'One', markdown: 'It\'s "quoted", but `"code"` -- (c) stays.\n\n![t](figure:kept)' },
    { title: 'Two', markdown: '![b](figure:bars)' },
  ],
  figures: [table('24 hours'), bars],
  sources: [{ title: 'Palim', url: 'https://palim.pages.dev' }],
  ...extra,
});
async function open(input: unknown) {
  const book = await buildBook(input);
  const zip = await JSZip.loadAsync(book.bytes);
  return { book, zip, read: (name: string) => zip.file(`EPUB/${name}`)!.async('text') };
}
const spine = (opf: string) => Array.from(opf.matchAll(/<itemref idref="([^"]+)"/g), (m) => m[1]);

test('contents come before the first chapter and nothing is left outside the reading order', async () => {
  const { read, zip } = await open(manuscript());
  const opf = await read('package.opf');
  assert.deepEqual(spine(opf), ['title', 'nav', 'chapter-1', 'chapter-2', 'sources', 'figures']);
  assert.doesNotMatch(opf, /linear=/);
  const nav = await read('nav.xhtml');
  assert.doesNotMatch(nav, /<img|epub:type="loi"/);
  assert.match(nav, /<a href="figures\.xhtml"[^>]*>Figures in words<\/a>/);
  // Every page is in the spine, and a chapter ends with its own last words.
  const pages = Object.keys(zip.files).filter((name) => name.endsWith('.xhtml'));
  assert.equal(pages.length, spine(opf).length);
  assert.doesNotMatch(await read('chapter-1.xhtml'), /rel="next"|<footer/);
});

test('one short chapter has no contents page', async () => {
  const { read } = await open({
    title: 'Note',
    language: 'en',
    chapters: [{ title: 'Start', markdown: 'Hello.' }],
  });
  assert.deepEqual(spine(await read('package.opf')), ['title', 'chapter-1']);
  assert.doesNotMatch(await read('nav.xhtml'), /epub:type="toc" href/);
});

test('a table of words is text in the book and in the preview', async () => {
  const { book, zip, read } = await open(manuscript());
  assert.equal(zip.file('EPUB/fig-kept.png'), null);
  const page = await read('chapter-1.xhtml');
  assert.match(page, /<td>Files &amp; previews<\/td><td style="text-align:right">24 hours<\/td>/);
  assert.doesNotMatch(page, /Read values/);
  assert.match(book.preview, /<div class="preview-table"><table>/);
  const drawn = await open(manuscript({ figures: [table({ sparkline: [1, 2, 3] }), bars] }));
  assert.ok(drawn.zip.file('EPUB/fig-kept.png'));
});

test('English prose gets printed quotation marks, and nothing else is rewritten', async () => {
  const { read } = await open(manuscript());
  const page = await read('chapter-1.xhtml');
  assert.match(page, /It’s “quoted”, but <code>&quot;code&quot;<\/code> -- \(c\) stays\./);
  assert.match(page, /Palim’s “own” limits\./);
  assert.match(await read('title.xhtml'), /<h1[^>]*>Reader’s “guide”<\/h1>/);
  assert.match(await read('package.opf'), /<dc:title>Reader&apos;s &quot;guide&quot;<\/dc:title>/);
  const french = await open(manuscript({ language: 'fr' }));
  assert.match(await french.read('chapter-1.xhtml'), /It's &quot;quoted&quot;/);
});

test('no kind of chapter drawing returns until the others have been used', () => {
  // These two titles both drew a rising sun in a real book.
  assert.deepEqual(openerTurns(['What happens to your file', 'Make your first one']), [0, 1]);
  assert.deepEqual(openerTurns(Array(6).fill('Same')), [0, 1, 2, 3, 4, 0]);
});

test('a short book keeps its contents to one page and its sections in the menu', async () => {
  const chapters = (sections: number, words = '') =>
    ['One', 'Two', 'Three'].map((title) => ({
      title,
      markdown: Array.from(
        { length: sections },
        (_, i) => `## Part ${i + 1}\n\nText. ${words}`,
      ).join('\n\n'),
    }));
  const nav = async (list: object[]) =>
    (await open({ title: 'Guide', language: 'en', chapters: list })).read('nav.xhtml');
  assert.doesNotMatch(await nav(chapters(2)), /class="sections" hidden/);
  const full = await nav(chapters(4));
  assert.equal(full.match(/class="sections" hidden="hidden"/g)?.length, 3);
  assert.match(full, /href="chapter-3\.xhtml#chapter-3-section-4"/);
  assert.doesNotMatch(await nav(chapters(4, 'word '.repeat(450))), /class="sections" hidden/);
});

test('chart numbers are written out at the back only when the chapter does not say them', async () => {
  const chart = {
    ...bars,
    data: [
      { label: 'Light grey', value: 16 },
      { label: 'Black', value: 1250 },
    ],
  };
  const pages = async (words: string) => {
    const { zip } = await open({
      title: 'Greys',
      language: 'en',
      chapters: [{ title: 'One', markdown: `${words}\n\n![b](figure:bars)` }],
      figures: [chart],
    });
    return Boolean(zip.file('EPUB/figures.xhtml'));
  };
  assert.equal(await pages('For a light grey, fill 16. Black takes 1,250.'), false);
  assert.equal(await pages('For a light grey, fill 16.'), true);
  assert.equal(await pages('Light grey is pale. Fill 16 squares. Black takes 1,250.'), true);
  assert.equal(await pages('A light grey fills 160, and black takes 1,250.'), true);
});

test('a tall diagram gives up width so its caption stays on the same page', async () => {
  const flow = (steps: number, extra = {}) => ({
    kind: 'mermaid',
    id: 'flow',
    alt: 'Steps.',
    caption: 'Steps.',
    source: `flowchart TD\n${Array.from({ length: steps }, (_, i) => `  A${i}[Step number ${i}] --> A${i + 1}[Step number ${i + 1}]`).join('\n')}`,
    ...extra,
  });
  const make = (steps: number) =>
    open({
      title: 'Flow',
      language: 'en',
      chapters: [{ title: 'One', markdown: '![f](figure:flow)' }],
      figures: [flow(steps)],
    });
  const tall = await make(3);
  const width = Number(/style="width:(\d+)%"/.exec(await tall.read('chapter-1.xhtml'))?.[1]);
  const png = await tall.zip.file('EPUB/fig-flow.png')!.async('uint8array');
  const size = new DataView(png.buffer, png.byteOffset);
  assert.ok(width > 0 && width < 100);
  assert.ok((size.getUint32(20) / size.getUint32(16)) * width <= 110);
  assert.doesNotMatch(tall.book.preview, /style="width:\d+%"\/>/);
  assert.deepEqual(tall.book.warnings, []);
  assert.match((await make(9)).book.warnings.join(), /too tall to share a page/);
  assert.doesNotMatch(await (await make(1)).read('chapter-1.xhtml'), /<img src="fig[^>]*style=/);
});
