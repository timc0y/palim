import { test } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { buildBook } from '../src/book.js';
import { inspectDocument, inspectZip } from '../src/archive.js';
import { BookSchema, LIMITS } from '../src/schema.js';
import { parseXml } from '../src/xml.js';
import { staticSvg, coverSvg } from '../src/figures.js';
import { coverArt, lineWords, openerArt } from '../public/cover-art.js';
import { rasterize } from '../src/raster.js';
import { BOOK_CSS, PREVIEW_CSS, PALIM_FONTS, PALIM_PALETTE } from '../src/book-styles.js';
import { simpleBook, pdf } from './helpers.js';
const time = new Date('2026-10-25T00:00:00Z');
test('EPUB has stored first mimetype and well-formed package, navigation and chapters', async () => {
  const book = await buildBook(simpleBook, new Map(), time);
  const view = new DataView(book.bytes.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  assert.equal(view.getUint16(8, true), 0);
  assert.equal(view.getUint16(28, true), 0);
  assert.equal(new TextDecoder().decode(book.bytes.slice(30, 38)), 'mimetype');
  const zip = await JSZip.loadAsync(book.bytes);
  assert.equal(await zip.file('mimetype')!.async('text'), 'application/epub+zip');
  for (const name of Object.keys(zip.files).filter((n) => /\.(xhtml|xml|opf|svg)$/.test(n)))
    parseXml(await zip.file(name)!.async('text'));
  const nav = await zip.file('EPUB/nav.xhtml')!.async('text');
  assert.match(nav, /epub:type="bodymatter" href="chapter-1.xhtml"/);
  assert.doesNotMatch(nav, /epub:type="bibliography"/);
  const info = await inspectDocument(book.bytes);
  assert.equal(info.title, simpleBook.title);
  assert.equal(info.creator, simpleBook.creator);
  assert.equal(info.sha256, book.hash);
});
test('reading direction follows the manuscript script in preview and EPUB', async () => {
  for (const [language, rtl] of [
    ['dv', true],
    ['ar-Latn', false],
    ['ff-Adlm', true],
  ] as const) {
    const book = await buildBook({ ...simpleBook, language });
    const zip = await JSZip.loadAsync(book.bytes);
    const opf = await zip.file('EPUB/package.opf')!.async('text');
    const chapter = await zip.file('EPUB/chapter-1.xhtml')!.async('text');
    assert.equal(/<html[^>]* dir="rtl"/.test(book.preview), rtl, language);
    assert.equal(/<html[^>]* dir="rtl"/.test(chapter), rtl, language);
    assert.equal(opf.includes('page-progression-direction="rtl"'), rtl, language);
  }
});
test('same input and clock produce byte-identical books', async () => {
  const a = await buildBook(simpleBook, new Map(), time),
    b = await buildBook(simpleBook, new Map(), time);
  assert.deepEqual(a.bytes, b.bytes);
  assert.equal(a.hash, b.hash);
  assert.equal(JSON.parse(a.source).manuscript.title, simpleBook.title);
});
test('the source sidecar records the rendering provenance without touching the bytes', async () => {
  const a = await buildBook(simpleBook, new Map(), time, 'test-build-revision');
  const sidecar = JSON.parse(a.source);
  assert.equal(sidecar.build, 'test-build-revision');
  assert.equal(sidecar.renderedAt, time.toISOString().replace(/\.\d{3}Z$/, 'Z'));
  assert.equal(sidecar.manuscript.title, simpleBook.title);
  // An absent build is recorded honestly as null, and bytes stay input+clock deterministic.
  const b = await buildBook(simpleBook, new Map(), time);
  assert.equal(JSON.parse(b.source).build, null);
  assert.deepEqual(a.bytes, b.bytes);
});
test('generated EPUB declares its cover image without a duplicate HTML cover in the spine', async () => {
  const book = await buildBook(simpleBook, new Map(), time);
  const zip = await JSZip.loadAsync(book.bytes);
  const opf = await zip.file('EPUB/package.opf')!.async('text');
  assert.match(opf, /id="cover-image"[^>]+properties="cover-image"/);
  assert.ok(zip.file('EPUB/cover.png'));
  assert.match(await zip.file('EPUB/chapter-1.xhtml')!.async('text'), /class="chapter-heading"/);
  assert.match(await zip.file('EPUB/chapter-1.xhtml')!.async('text'), /Chapter 1<\/p>/);
  assert.equal(zip.file('EPUB/cover.xhtml'), null);
  assert.doesNotMatch(opf, /<itemref idref="cover"/);
  assert.match(opf, /<spine><itemref idref="title"/);
});
test('manuscript XML characters and metadata are escaped', async () => {
  const b = await buildBook(
    { ...simpleBook, title: 'A & B < C', creator: '"Someone" & Co' },
    new Map(),
    time,
  );
  assert.equal((await inspectDocument(b.bytes)).title, 'A & B < C');
  assert.match(b.preview, /A &amp; B &lt; C/);
});
test('raw HTML is text rather than executable content', async () => {
  const b = await buildBook({
    ...simpleBook,
    chapters: [
      {
        title: 'Safety',
        markdown: '<script>alert(1)</script>\n\n<iframe src="https://evil.example"></iframe>',
      },
    ],
  });
  assert.doesNotMatch(b.preview, /<script|<iframe/i);
  assert.match(b.preview, /&lt;script&gt;/);
});
test('external images are refused rather than fetched', async () => {
  await assert.rejects(
    buildBook({
      ...simpleBook,
      chapters: [{ title: 'No remote', markdown: '![remote](https://evil.example/a.png)' }],
    }),
    /defined figure/,
  );
});
test('Mermaid and data charts render with captions and no remote resources', async () => {
  const b = await buildBook({
    ...simpleBook,
    chapters: [
      { title: 'Figures', markdown: '![Architecture](figure:flow)\n\n![Values](figure:bars)' },
    ],
    figures: [
      {
        kind: 'mermaid',
        id: 'flow',
        alt: 'A goes to B',
        caption: 'A real sequence',
        source: 'flowchart TD\n A[Input] --> B[Result]',
      },
      {
        kind: 'bars',
        id: 'bars',
        alt: 'One value of three',
        caption: 'An example',
        source: 'Synthetic test data',
        unit: 'Count',
        data: [{ label: 'A', value: 3 }],
      },
    ],
  });
  const zip = await JSZip.loadAsync(b.bytes);
  for (const file of ['cover.png', 'fig-flow.png', 'fig-bars.png']) {
    const png = await zip.file(`EPUB/${file}`)!.async('uint8array');
    assert.deepEqual([...png.slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    const size = new DataView(png.buffer, png.byteOffset);
    assert.equal(size.getUint32(16), 1200);
    assert.ok(size.getUint32(20) > 0 && size.getUint32(20) <= 5200);
  }
  assert.ok(!Object.keys(zip.files).some((name) => name.endsWith('.svg')));
  const opf = await zip.file('EPUB/package.opf')!.async('text');
  assert.doesNotMatch(opf, /image\/svg\+xml|pre-paginated/);
  assert.match(opf, /rendition:layout">reflowable/);
  assert.match(await zip.file('EPUB/chapter-1.xhtml')!.async('text'), /<h1>Figures<\/h1>/);
  assert.match(await zip.file('EPUB/chapter-1.xhtml')!.async('text'), /figcaption/);
  assert.match(
    await zip.file('EPUB/chapter-1.xhtml')!.async('text'),
    /class="figure-number">Figure 1\.<\/span>/,
  );
  assert.match(
    await zip.file('EPUB/chapter-1.xhtml')!.async('text'),
    /class="figure-number">Figure 2\.<\/span>/,
  );
});
test('unused and duplicate figures fail clearly', async () => {
  const f = {
    kind: 'mermaid',
    id: 'flow',
    alt: 'A goes to B',
    caption: 'A sequence',
    source: 'flowchart TD\n A-->B',
  };
  await assert.rejects(buildBook({ ...simpleBook, figures: [f] }), /not referenced/);
  assert.equal(BookSchema.safeParse({ ...simpleBook, figures: [f, f] }).success, false);
});
test('consecutive figure references retain semantic captions and stable numbers', async () => {
  const figure = {
    kind: 'bars',
    id: 'bars',
    alt: 'One value of three',
    caption: 'The stated value',
    source: 'Synthetic test data',
    unit: 'Count',
    data: [{ label: 'A', value: 3 }],
  };
  const book = await buildBook({
    ...simpleBook,
    chapters: [{ title: 'Figures', markdown: '![First](figure:bars)\n![Again](figure:bars)' }],
    figures: [figure],
  });
  const zip = await JSZip.loadAsync(book.bytes);
  const chapter = await zip.file('EPUB/chapter-1.xhtml')!.async('text');
  const document = parseXml(chapter);
  const figures = Array.from(document.getElementsByTagName('figure'));
  assert.equal(figures.length, 2);
  assert.ok(figures.every((node) => node.parentNode?.nodeName === 'section'));
  assert.equal(document.getElementsByTagName('figcaption').length, 2);
  assert.equal((chapter.match(/Figure 1\./g) || []).length, 2);
  assert.doesNotMatch(chapter, /<p><figure/);
});
test('figures mixed with prose or headings explain how to fix placement', async () => {
  for (const markdown of [
    'Read this ![Chart](figure:bars) first.',
    '## ![Chart](figure:bars)',
    '![Chart](figure:bars)\nA paragraph without a blank line.',
  ])
    await assert.rejects(
      buildBook({
        ...simpleBook,
        chapters: [{ title: 'Figures', markdown }],
        figures: [
          {
            kind: 'bars',
            id: 'bars',
            alt: 'One value of three',
            caption: 'A stated value',
            source: 'Synthetic test data',
            unit: 'Count',
            data: [{ label: 'A', value: 3 }],
          },
        ],
      }),
      /put figure references in their own paragraph.*blank line/,
    );
});
test('figure schema rejects missing alt, fabricated numeric types and unsafe identifiers', () => {
  for (const f of [
    {
      kind: 'bars',
      id: 'x',
      alt: '',
      caption: 'x',
      unit: 'x',
      source: 'x',
      data: [{ label: 'a', value: 1 }],
    },
    {
      kind: 'bars',
      id: '../x',
      alt: 'x',
      caption: 'x',
      unit: 'x',
      source: 'x',
      data: [{ label: 'a', value: 1 }],
    },
    {
      kind: 'bars',
      id: 'x',
      alt: 'x',
      caption: 'x',
      unit: 'x',
      source: 'x',
      data: [{ label: 'a', value: Infinity }],
    },
  ])
    assert.equal(BookSchema.safeParse({ ...simpleBook, figures: [f] }).success, false);
});
test('unsafe SVG scripts, external references and foreignObject are rejected', () => {
  for (const content of [
    '<script>x</script>',
    '<foreignObject/>',
    '<image href="https://evil.example/x"/>',
    '<rect onclick="alert(1)"/>',
  ])
    assert.throws(() => staticSvg(`<svg xmlns="http://www.w3.org/2000/svg">${content}</svg>`));
});
test('XML rejects entities, DTDs and malformed documents', () => {
  for (const s of [
    '<!DOCTYPE x [<!ENTITY x SYSTEM "file:///etc/passwd">]><x>&x;</x>',
    '<x><y></x>',
    '<x>\u0000</x>',
  ]) {
    if (s.includes('\u0000'))
      assert.equal(BookSchema.safeParse({ ...simpleBook, title: '\u0000' }).success, false);
    else assert.throws(() => parseXml(s));
  }
});
test('source URLs require HTTPS without credentials', () => {
  for (const url of [
    'http://example.com',
    'javascript:alert(1)',
    'https://user:password@example.com',
  ])
    assert.equal(
      BookSchema.safeParse({ ...simpleBook, sources: [{ title: 'Source', url }] }).success,
      false,
    );
});
test('invalid language and oversized input do not build', async () => {
  await assert.rejects(buildBook({ ...simpleBook, language: 'not a language' }));
  await assert.rejects(buildBook({ ...simpleBook, title: 'x'.repeat(161) }));
  await assert.rejects(
    buildBook({
      ...simpleBook,
      chapters: [{ title: 'Long', markdown: 'x'.repeat(LIMITS.manuscript) }],
    }),
  );
});
test('PDF forwarding inspection leaves every input byte intact', async () => {
  const bytes = pdf(),
    before = bytes.slice();
  const info = await inspectDocument(bytes);
  assert.equal(info.type, 'application/pdf');
  assert.deepEqual(bytes, before);
});
test('ZIP format alone is not an EPUB', async () => {
  const zip = new JSZip();
  zip.file('a.txt', 'hello');
  await assert.rejects(
    inspectDocument(await zip.generateAsync({ type: 'uint8array' })),
    /metadata/,
  );
});
test('unsafe archive paths and case aliases are rejected before decompression', async () => {
  for (const names of [['../outside'], ['A.txt', 'a.txt'], ['/absolute'], ['C:\\outside']]) {
    const zip = new JSZip();
    for (const name of names) zip.file(name, 'x', { createFolders: false });
    const bytes = await zip.generateAsync({ type: 'uint8array' });
    assert.throws(() => inspectZip(bytes));
  }
});
test('malformed central directory and truncated inputs are rejected', async () => {
  const b = await buildBook(simpleBook);
  assert.throws(() => inspectZip(b.bytes.slice(0, -10)));
  const c = b.bytes.slice();
  c[c.length - 6] = 255;
  assert.throws(() => inspectZip(c));
});
test('declared oversized metadata is bounded during inflation', async () => {
  const z = new JSZip();
  z.file('mimetype', 'application/epub+zip');
  z.file('META-INF/container.xml', 'x'.repeat(LIMITS.xml + 1));
  await assert.rejects(
    inspectDocument(await z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })),
    /decoded limit/,
  );
});
test('font obfuscation is accepted but content encryption is refused', async () => {
  for (const [algorithm, accepted] of [
    ['http://www.idpf.org/2008/embedding', true],
    ['urn:example:drm', false],
  ] as const) {
    const b = await buildBook(simpleBook);
    const z = await JSZip.loadAsync(b.bytes);
    z.file(
      'META-INF/encryption.xml',
      `<encryption><EncryptionMethod Algorithm="${algorithm}"/></encryption>`,
    );
    const bytes = await z.generateAsync({ type: 'uint8array' });
    if (accepted) assert.equal((await inspectDocument(bytes)).type, 'application/epub+zip');
    else await assert.rejects(inspectDocument(bytes), /Protected content/);
  }
});

test('combined reading preview has one title and unique chapter anchors', async () => {
  const book = await buildBook(
    {
      ...simpleBook,
      chapters: [
        {
          title: 'First chapter',
          markdown: 'Opening paragraph.\n\n## An explanation\n\nSome detail.',
        },
        {
          title: 'Reading $$ amounts',
          markdown: 'Another opening.\n\n## An explanation\n\nMore detail.',
        },
      ],
    },
    new Map(),
    time,
  );
  assert.ok(book.preview.includes('aria-label="Reading $$ amounts"'));
  assert.equal((book.preview.match(/<h1[ >]/g) || []).length, 1);
  const ids = [...book.preview.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  assert.match(book.preview, /href="#chapter-2"/);
  assert.match(book.preview, /<h3 id="chapter-2-section-1"/);
  assert.doesNotMatch(book.preview, /<h4/);
  assert.doesNotMatch(book.preview, /class="cover"/);
});

test('preview omits redundant single-chapter contents and starts chapter lists closed', async () => {
  const short = await buildBook(simpleBook, new Map(), time);
  assert.doesNotMatch(short.preview, /id="contents"|href="#contents"/);
  assert.match(short.preview, /href="#top">Back to top/);
  assert.match(
    short.preview,
    /<h1 id="top" tabindex="-1">A useful guide<\/h1><p class="preview-meta">The author<\/p>/,
  );
  const untitledChapter = await buildBook({
    ...simpleBook,
    chapters: [
      { title: simpleBook.title, markdown: 'Opening paragraph.\n\n## Next steps\n\nContinue.' },
    ],
  });
  assert.doesNotMatch(untitledChapter.preview, /<header class="chapter-heading">/);
  assert.match(untitledChapter.preview, /<h2[^>]*>Next steps</);
  const chapters = Array.from({ length: 7 }, (_, index) => ({
    title: `Chapter ${index + 1}`,
    markdown: 'Enough text for a chapter.',
  }));
  const long = await buildBook({ ...simpleBook, chapters }, new Map(), time);
  assert.match(long.preview, /<details><summary id="contents">Contents/);
});

test('a title the cover fonts cannot draw is reported instead of silently lost', async () => {
  const plain = await buildBook({ ...simpleBook, title: 'Café Łódź — notes' }, new Map(), time);
  assert.equal(
    plain.warnings.some((warning) => warning.includes('cover')),
    false,
  );
  const count = async (title: string) =>
    (await buildBook({ ...simpleBook, title }, new Map(), time)).warnings.filter((warning) =>
      warning.includes('cover'),
    ).length;
  assert.equal(await count('Как работают маяки'), 0);
  assert.equal(await count('كيف تعمل المنارات'), 1);
});

test('a Japanese title is lettered on the cover and breaks between phrases', async () => {
  const words = (text: string) => lineWords(text).map(({ word, gap }) => gap + word);
  assert.deepEqual(words('The long  winter'), ['The', ' long', ' winter']);
  const night = words('眠れない夜のために、読む本（上）');
  assert.equal(night.join(''), '眠れない夜のために、読む本（上）');
  assert.ok(night.includes('夜のために、'));
  for (const word of night) assert.doesNotMatch(word, /^[、。）ーのにを]|（$/);

  const title = '眠れない夜のために';
  const book = {
    ...simpleBook,
    title,
    subtitle: '～光と影～',
    creator: '山田 花子',
    language: 'ja',
  };
  assert.deepEqual((await buildBook(book, new Map(), time)).warnings, []);
  // Every character leaves a mark: a blank would match the same drawing without it.
  const drawn = (text: string) =>
    rasterize(
      `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><text x="10" y="80" font-family="Manrope" font-size="70">${text}</text></svg>`,
    );
  const blank = Buffer.from(await drawn(''));
  for (const ch of '眠夜のアー～―々「') assert.ok(!blank.equals(await drawn(ch)), ch);
  // Characters this font lacks are still reported.
  const rare = await buildBook({ ...book, title: '한국어' }, new Map(), time);
  assert.equal(rare.warnings.filter((warning) => warning.includes('cover')).length, 1);
});

test('a title always draws the same cover art, and another title draws something else', () => {
  assert.equal(coverArt('Night trains', 400), coverArt(' night trains ', 400));
  assert.notEqual(coverArt('Night trains', 400), coverArt('Garden diary', 400));
  const rows = Array.from(coverArt('Night trains', 400).matchAll(/M\d+ (\d+)h/g), (m) =>
    Number(m[1]),
  );
  assert.ok(rows.length > 0 && rows.every((y) => y >= 400 && y < 1600));
  // Lettering that fills the cover leaves no room for a sliver of art.
  assert.equal(coverArt('Night trains', 1500), '');
});

test('each chapter opens with its own white-on-black art, drawn from its title', async () => {
  assert.notEqual(openerArt('Night trains'), openerArt('Garden diary'));
  const book = await buildBook({
    title: 'Two chapters',
    language: 'en',
    chapters: [
      { title: 'Night trains', markdown: 'One.' },
      { title: 'Garden diary', markdown: 'Two.' },
    ],
  });
  const zip = await JSZip.loadAsync(book.bytes);
  const opf = await zip.file('EPUB/package.opf')!.async('text');
  for (const n of [1, 2]) {
    assert.match(opf, new RegExp(`href="opener-${n}.png" media-type="image/png"`));
    const page = await zip.file(`EPUB/chapter-${n}.xhtml`)!.async('text');
    // Decoration: it carries no information, so readers hear nothing for it.
    assert.match(page, new RegExp(`<img class="opener" src="opener-${n}.png" alt=""/>`));
    const png = await zip.file(`EPUB/opener-${n}.png`)!.async('uint8array');
    assert.notEqual(png.length, 0);
  }
  assert.ok(book.preview.includes(openerArt('Garden diary')));
  assert.doesNotMatch(book.preview, /opener-\d\.png/);
});

test('a plain book has a white cover, no chapter art, and keeps its figures', async () => {
  const chapters = [{ title: 'Night trains', markdown: '![Chart](figure:bars)' }];
  const figures = [
    {
      id: 'bars',
      kind: 'bars',
      caption: 'Two bars.',
      alt: 'Two bars, one longer.',
      source: 'Synthetic test data',
      unit: 'Count',
      data: [
        { label: 'A', value: 1 },
        { label: 'B', value: 2 },
      ],
    },
  ];
  const book = { title: 'Quiet', language: 'en', chapters, figures };
  const plain = await buildBook({ ...book, plain: true });
  const zip = await JSZip.loadAsync(plain.bytes);
  assert.ok(zip.file('EPUB/fig-bars.png'));
  assert.equal(zip.file('EPUB/opener-1.png'), null);
  assert.doesNotMatch(await zip.file('EPUB/chapter-1.xhtml')!.async('text'), /opener/);
  assert.doesNotMatch(plain.preview, /<svg class="opener"/);
  assert.doesNotMatch(coverSvg('Quiet', undefined, undefined, 'plain'), /<path/);
  // Another drawing changes the cover and nothing else about the title.
  assert.notEqual(
    coverSvg('Quiet', undefined, undefined, 1),
    coverSvg('Quiet', undefined, undefined),
  );
  await assert.rejects(buildBook({ ...book, drawing: 100 }), /could not be rendered/);
});

test('cover retains maximum-length metadata without invalid or off-page text', () => {
  const title = 'W'.repeat(160),
    subtitle = 'S'.repeat(240),
    creator = 'A'.repeat(160);
  const document = parseXml(coverSvg(title, subtitle, creator));
  const texts = Array.from(document.getElementsByTagName('text'));
  assert.equal(texts.map((node) => node.textContent).join(''), title + subtitle + creator);
  for (const node of texts) {
    const size = Number(node.getAttribute('font-size'));
    const x = Number(node.getAttribute('x'));
    const y = Number(node.getAttribute('y'));
    assert.ok(Number.isFinite(size) && size > 0);
    assert.ok(y - size >= 0 && y < 1520);
    assert.ok(x + Array.from(node.textContent || '').length * size < 1152);
  }
});

test('EPUB styles inherit reader colours and generated artwork uses canonical palette tokens', () => {
  // Only links may override the browser default, and only with the reader's ink.
  assert.match(BOOK_CSS, /a \{ color: inherit;/);
  const otherStyles = BOOK_CSS.replace('a { color: inherit;', 'a {');
  assert.equal(/(^|[;{\s])(color|background(-color)?)\s*:/i.test(otherStyles), false);
  const bodyRule = /body \{([^}]+)\}/.exec(BOOK_CSS)?.[1] ?? '';
  assert.equal(bodyRule.includes('font-family'), false);
  assert.equal(PREVIEW_CSS.includes('IBM Plex Mono'), false);
  assert.equal(/table\s*\{[^}]*table-layout/.test(BOOK_CSS), false);

  const cover = parseXml(coverSvg('Title', 'Sub', 'Author'));
  const texts = Array.from(cover.getElementsByTagName('text'));
  assert.equal(texts.map((node) => node.textContent).join(''), 'TitleSubAuthor');
  for (const node of texts) assert.equal(node.getAttribute('x'), '96');
  assert.ok(coverSvg('Title', 'Sub', 'Author').includes(PALIM_PALETTE.cover));
  assert.ok(coverSvg('Title', 'Sub', 'Author').includes(PALIM_PALETTE.coverSoft));

  const diagram = staticSvg(
    '<svg xmlns="http://www.w3.org/2000/svg"><rect fill="var(--_bg)"/><text fill="var(--_fg)" font-family="var(--_fm)">Hi</text></svg>',
  );
  assert.doesNotMatch(diagram, /var\(--_/);
  assert.ok(diagram.includes(PALIM_PALETTE.field));
  assert.ok(diagram.includes(PALIM_PALETTE.ink));
  assert.ok(diagram.includes(PALIM_FONTS.reading));
});

test('a difficult book — long headings, wide tables, dense uncertainty plots — keeps its meaning', async () => {
  const longHeading =
    'A heading that runs far beyond any reasonable measure and keeps going until it tests every wrapping rule the reading system owns';
  const wideRows = Array.from({ length: 4 }, (_, r) =>
    Array.from({ length: 6 }, (_, c) => `r${r}c${c}`),
  );
  const b = await buildBook(
    {
      title: 'Difficult Cases',
      language: 'en',
      chapters: [
        {
          title: longHeading,
          markdown: [
            '![Dense uncertainty plot](figure:dense)',
            '',
            '![Wide table](figure:wide)',
          ].join('\n'),
        },
      ],
      figures: [
        {
          kind: 'plot',
          id: 'dense',
          alt: 'Six aligned series with uncertainty bands across twelve samples.',
          caption: 'Dense plot.',
          xLabels: ['Jan', 'Jun', 'Dec'],
          series: Array.from({ length: 6 }, (_, s) => ({
            label: `series-${s}`,
            values: Array.from({ length: 12 }, (_, i) => s * 10 + i),
            band: Array.from({ length: 12 }, () => 1.5),
          })),
          pins: [{ at: 11, note: 'End of series', series: 5 }],
          thresholds: [{ at: 25, label: 'SLA' }],
        },
        {
          kind: 'table',
          id: 'wide',
          alt: 'A table at the six-column boundary.',
          caption: 'Wide table.',
          columns: Array.from({ length: 6 }, (_, c) => ({ label: `col-${c}` })),
          rows: wideRows.map((cells) => ({ cells })),
        },
      ],
    },
    new Map(),
    time,
  );
  // Valid packaging first: the difficult content must not break the container.
  const zip = await JSZip.loadAsync(b.bytes);
  assert.equal(await zip.file('mimetype')!.async('text'), 'application/epub+zip');
  const chapter = await zip.file('EPUB/chapter-1.xhtml')!.async('text');
  // The long heading survives whole — truncated headings are lost meaning.
  assert.ok(chapter.includes(longHeading), 'long heading survives whole');
  // The plot is a plate with a textual alternative. The table is text at any width.
  assert.ok(zip.file('EPUB/fig-dense.png'), 'dense plot rendered');
  for (const [column, cell] of wideRows.flatMap((row) => Array.from(row.entries())))
    assert.ok(
      chapter.includes(`<td data-label="col-${column}">${cell}</td>`),
      'every cell is text beside its column name',
    );
  assert.ok(chapter.includes('six-column boundary'), 'table alternative survives');
  assert.ok(chapter.includes('Six aligned series'), 'plot alternative survives');
});

test('six visual primitives, wide 90deg plates, EPUB3 footnotes and Artifacts index build cleanly', async () => {
  const b = await buildBook(
    {
      title: 'How SQLite WAL Works',
      subtitle: 'Frames, snapshots and checkpoints',
      creator: 'Palim',
      language: 'en',
      chapters: [
        {
          title: 'Append-Only Frames',
          markdown: [
            'Write-ahead logging appends modified pages as fixed frames.[^coalesce]',
            '',
            '![Throughput](figure:throughput)',
            '',
            '![State graph](figure:states)',
            '',
            '![Request trace](figure:spans)',
            '',
            '![Frame header](figure:header)',
            '',
            '![Attention formula](figure:attention)',
            '',
            '![Engine comparison](figure:engines)',
          ].join('\n'),
          footnotes: [
            {
              id: 'coalesce',
              text: 'Repeated updates to one page coalesce; only the latest frame copies back.',
            },
          ],
        },
      ],
      figures: [
        {
          kind: 'plot',
          id: 'throughput',
          alt: 'WAL stays above rollback under mixed writers.',
          caption: 'Writer throughput across concurrent writers.',
          xLabels: ['1', '16', '64 writers'],
          series: [
            { label: 'WAL', values: [42, 48, 52, 47, 38], band: [3, 4, 4, 5, 6] },
            { label: 'Rollback', values: [34, 22, 14, 10, 8], style: 'dashed' },
          ],
          thresholds: [{ at: 45, label: 'SLA 45k/s' }],
          pins: [{ at: 3, note: 'Auto-checkpoint' }],
          footnote: 'Measured on 4 KB pages.',
        },
        {
          kind: 'graph',
          id: 'states',
          alt: 'Request flows through parse and pack to done.',
          caption: 'Pipeline flow with retry and cache paths.',
          nodes: [
            { id: 'in', label: 'in' },
            { id: 'parse', label: 'parse' },
            { id: 'retry', label: 'retry', emphasis: 'muted' },
            { id: 'pack', label: 'pack' },
            { id: 'cache', label: 'cache' },
            { id: 'done', label: 'done', emphasis: 'terminal' },
          ],
          edges: [
            { from: 'in', to: 'parse' },
            { from: 'parse', to: 'pack' },
            { from: 'pack', to: 'done' },
            { from: 'parse', to: 'retry', style: 'dashed' },
            { from: 'retry', to: 'done', style: 'dashed' },
            { from: 'parse', to: 'cache' },
          ],
        },
        {
          kind: 'trace',
          id: 'spans',
          alt: 'Four execution spans across 94 milliseconds.',
          caption: 'Request span trace.',
          unit: 'ms',
          wide: true,
          lanes: [
            { label: 'parse', start: 0, duration: 9 },
            { label: 'raster x3', start: 9, duration: 38, style: 'outline' },
            { label: 'zip epub', start: 47, duration: 13 },
            { label: 'smtp send', start: 60, duration: 34 },
          ],
        },
        {
          kind: 'anatomy',
          id: 'header',
          alt: 'Three 32-bit rows of a WAL frame header.',
          caption: 'WAL frame header layout.',
          scale: ['0', '16', '31b'],
          rows: [
            {
              offset: '+0x00',
              fields: [
                { label: 'page_number', span: 1 },
                { label: 'db_size_commit', span: 1, emphasis: 'filled' },
              ],
            },
            {
              offset: '+0x08',
              fields: [
                { label: 'salt_1', span: 1, emphasis: 'muted' },
                { label: 'salt_2', span: 1, emphasis: 'muted' },
              ],
            },
            {
              offset: '+0x10',
              fields: [{ label: 'cumulative checksum (s0, s1)', span: 2 }],
            },
          ],
        },
        {
          kind: 'equation',
          id: 'attention',
          alt: 'Scaled dot-product attention equation.',
          caption: 'Scaled dot-product attention.',
          lhs: 'Attention(Q,K,V)',
          prefix: 'softmax',
          fraction: { numerator: 'QK^T', denominator: 'sqrt(d_k)' },
          suffix: 'V',
          terms: [
            { label: 'similarity scores', position: 'top', at: 0.62 },
            { label: 'row probabilities', position: 'bottom', at: 0.42 },
            { label: 'variance scale', position: 'bottom', at: 0.68 },
          ],
        },
        {
          kind: 'table',
          id: 'engines',
          alt: 'Comparison of SQLite WAL, PostgreSQL and DuckDB.',
          caption: 'Embedded and server engine comparison.',
          columns: [
            { label: 'Engine' },
            { label: 'p99', align: 'right' },
            { label: 'Scaling' },
            { label: 'Score', align: 'right' },
          ],
          rows: [
            { cells: ['SQLite WAL', '0.4ms', { sparkline: [1, 2, 3, 4] }, { score: 4, max: 5 }] },
            { cells: ['PostgreSQL', '2.1ms', { sparkline: [1, 2, 4, 5] }, { score: 5, max: 5 }] },
            { cells: ['DuckDB', '8.4ms', { sparkline: [1, 2, 3, 3] }, { score: 3, max: 5 }] },
          ],
        },
      ],
    },
    new Map(),
    time,
  );
  const zip = await JSZip.loadAsync(b.bytes);
  assert.ok(!Object.keys(zip.files).some((name) => name.endsWith('.svg')));
  for (const id of ['throughput', 'states', 'spans', 'header', 'attention', 'engines']) {
    const png = await zip.file(`EPUB/fig-${id}.png`)!.async('uint8array');
    assert.deepEqual([...png.slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    const size = new DataView(png.buffer, png.byteOffset);
    assert.equal(size.getUint32(16), 1200);
    if (id === 'spans') {
      // wide: true rotates landscape trace 90deg onto a taller portrait plate.
      assert.ok(size.getUint32(20) > 1200);
    }
  }
  const nav = await zip.file('EPUB/nav.xhtml')!.async('text');
  parseXml(nav);
  assert.match(nav, /Figures in words/);
  assert.match(nav, /href="figures.xhtml"/);
  const words = await zip.file('EPUB/figures.xhtml')!.async('text');
  parseXml(words);
  assert.match(words, /id="values-throughput"/);
  assert.match(words, /id="values-engines"/);

  const ch1 = await zip.file('EPUB/chapter-1.xhtml')!.async('text');
  parseXml(ch1);
  assert.match(ch1, /epub:type="noteref"/);
  assert.match(ch1, /epub:type="footnote"/);
  assert.match(ch1, /Measured on 4 KB pages\./);
  assert.match(ch1, /Repeated updates to one page coalesce/);
  const ids = [...b.preview.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
});

test('plot figures reject silently shifted meaning at intake', async () => {
  const base = { alt: 'A described figure', caption: 'A stated caption' };
  const aligned = {
    ...base,
    kind: 'plot',
    id: 'curve',
    series: [
      { label: 'a', values: [1, 2, 3] },
      { label: 'b', values: [2, 3, 4] },
    ],
  };
  const invalid = [
    // A band with fewer values than its series is uncertainty silently dropped.
    {
      ...aligned,
      series: [{ label: 'a', values: [1, 2, 3], band: [0.5, 0.5] }],
    },
    // A y-range that does not increase inverts the chart without a word.
    { ...aligned, yRange: [10, -10] },
    { ...aligned, yRange: [5, 5] },
    // Series of unequal length have no represented alignment; stretching them
    // independently across the width invents one.
    {
      ...aligned,
      series: [
        { label: 'a', values: [1, 2, 3] },
        { label: 'b', values: [2, 3] },
      ],
    },
    // Pins are sample positions: a fractional or out-of-range pin is moved silently.
    { ...aligned, pins: [{ at: 1.5, note: 'A note' }] },
    { ...aligned, pins: [{ at: 7, note: 'A note' }] },
    { ...aligned, pins: [{ at: -1, note: 'A note' }] },
  ];
  for (const figure of invalid) {
    const manuscript = {
      ...simpleBook,
      chapters: [{ title: 'Figures', markdown: `![x](figure:${figure.id})` }],
      figures: [figure],
    };
    assert.equal(BookSchema.safeParse(manuscript).success, false, JSON.stringify(figure));
    await assert.rejects(buildBook(manuscript), (error: unknown) => {
      assert.equal((error as { code?: string }).code, 'INVALID_MANUSCRIPT');
      return true;
    });
  }
  // Domain-marked labels remain independent of sample count; aligned valid plots keep meaning.
  const valid = {
    ...aligned,
    xLabels: ['start', 'middle', 'end'],
    series: [
      { label: 'a', values: [1, 2, 3], band: [0.5, 0.5, 0.5] },
      { label: 'b', values: [2, 3, 4] },
    ],
    yRange: [0, 5],
    pins: [{ at: 1, note: 'A note' }],
  };
  assert.equal(
    BookSchema.safeParse({
      ...simpleBook,
      chapters: [{ title: 'Figures', markdown: '![x](figure:curve)' }],
      figures: [valid],
    }).success,
    true,
  );
});

test('graph, anatomy and plot figures with dangling references are refused at intake', async () => {
  const base = { alt: 'A described figure', caption: 'A stated caption' };
  const graph = {
    ...base,
    kind: 'graph',
    id: 'flow',
    nodes: [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
    ],
    edges: [{ from: 'a', to: 'b' }],
  };
  const invalid = [
    { ...graph, edges: [{ from: 'a', to: 'missing' }] },
    { ...graph, edges: [{ from: 'ghost', to: 'b' }] },
    { ...graph, pins: [{ at: 'missing', note: 'A note' }] },
    { ...graph, nodes: [...graph.nodes, { id: 'a', label: 'Again' }] },
    {
      ...base,
      kind: 'anatomy',
      id: 'layout',
      rows: [{ fields: [{ label: 'present', span: 1 }] }],
      pins: [{ at: 'missing', note: 'A note' }],
    },
    {
      ...base,
      kind: 'plot',
      id: 'curve',
      series: [{ label: 's', values: [1, 2] }],
      pins: [{ at: 1, note: 'A note', series: 3 }],
    },
  ];
  for (const figure of invalid) {
    const manuscript = {
      ...simpleBook,
      chapters: [{ title: 'Figures', markdown: `![x](figure:${figure.id})` }],
      figures: [figure],
    };
    assert.equal(BookSchema.safeParse(manuscript).success, false, JSON.stringify(figure));
    await assert.rejects(buildBook(manuscript), (error: unknown) => {
      assert.equal((error as { code?: string }).code, 'INVALID_MANUSCRIPT');
      return true;
    });
  }
  const valid = [
    { ...graph, pins: [{ at: 'a', note: 'A note' }] },
    {
      ...base,
      kind: 'anatomy',
      id: 'layout',
      rows: [{ fields: [{ label: 'present', span: 1 }] }],
      pins: [{ at: 'present', note: 'A note' }],
    },
    {
      ...base,
      kind: 'plot',
      id: 'curve',
      series: [
        { label: 's', values: [1, 2] },
        { label: 't', values: [2, 1] },
      ],
      pins: [{ at: 1, note: 'A note', series: 1 }],
    },
  ];
  for (const figure of valid) {
    const manuscript = {
      ...simpleBook,
      chapters: [{ title: 'Figures', markdown: `![x](figure:${figure.id})` }],
      figures: [figure],
    };
    assert.equal(BookSchema.safeParse(manuscript).success, true, JSON.stringify(figure));
    const book = await buildBook(manuscript);
    assert.ok(book.bytes.length > 0);
  }
});

test('table rows with missing or extra cells are refused at intake', async () => {
  const base = {
    alt: 'A described figure',
    caption: 'A stated caption',
    kind: 'table',
    id: 'grid',
  };
  for (const rows of [
    [{ cells: ['a', 'b'] }],
    [{ cells: ['a', 'b', 'c', 'extra'] }],
    [{ cells: ['a', 'b', 'c'] }, { cells: ['a', 'b'] }],
  ]) {
    const figure = {
      ...base,
      columns: [{ label: 'A' }, { label: 'B' }, { label: 'C' }],
      rows,
    };
    assert.equal(
      BookSchema.safeParse({
        ...simpleBook,
        figures: [figure],
      }).success,
      false,
      JSON.stringify(rows),
    );
  }
  const aligned = {
    ...base,
    columns: [{ label: 'A' }, { label: 'B' }, { label: 'C' }],
    rows: [{ cells: ['a', 'b', 'c'] }],
  };
  const manuscript = {
    ...simpleBook,
    chapters: [{ title: 'Figures', markdown: '![x](figure:grid)' }],
    figures: [aligned],
  };
  assert.equal(BookSchema.safeParse(manuscript).success, true);
  assert.ok((await buildBook(manuscript)).bytes.length > 0);
});

test('wide rotates only primitive plates and is rejected on mermaid, bars and image figures', () => {
  const base = { alt: 'A described figure', caption: 'A stated caption', wide: true };
  const rejected = [
    { ...base, kind: 'mermaid', id: 'm', source: 'flowchart TD\n A-->B' },
    {
      ...base,
      kind: 'bars',
      id: 'b',
      unit: 'x',
      source: 'Synthetic test data',
      data: [{ label: 'a', value: 1 }],
    },
    { ...base, kind: 'image', id: 'i', assetId: '00000000-0000-4000-8000-000000000001' },
  ];
  for (const figure of rejected)
    assert.equal(
      BookSchema.safeParse({ ...simpleBook, figures: [figure] }).success,
      false,
      figure.kind,
    );
  const accepted = [
    { ...base, kind: 'plot', id: 'p', series: [{ label: 's', values: [1, 2] }] },
    {
      ...base,
      kind: 'graph',
      id: 'g',
      nodes: [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' },
      ],
      edges: [{ from: 'a', to: 'b' }],
    },
    { ...base, kind: 'trace', id: 't', lanes: [{ label: 'a', start: 0, duration: 3 }] },
    { ...base, kind: 'anatomy', id: 'a', rows: [{ fields: [{ label: 'f', span: 1 }] }] },
    { ...base, kind: 'equation', id: 'e', expression: 'x + y' },
    {
      ...base,
      kind: 'table',
      id: 'tb',
      columns: [{ label: 'A' }, { label: 'B' }],
      rows: [{ cells: ['a', 'b'] }],
    },
  ];
  for (const figure of accepted)
    assert.equal(
      BookSchema.safeParse({ ...simpleBook, figures: [figure] }).success,
      true,
      figure.kind,
    );
});

test('a drawing is lettered in full or refused, never printed with holes', async () => {
  const drawn = (expression: string) =>
    buildBook(
      {
        title: 'Swing',
        chapters: [{ title: 'Time', markdown: '![Formula](figure:swing)' }],
        figures: [{ id: 'swing', kind: 'equation', expression, alt: 'Formula', caption: 'One.' }],
      },
      new Map(),
      time,
    );
  await drawn('Δt ≈ 2π√(L/g), CO₂, <Москва>');
  await assert.rejects(drawn('Done ✓'), /Figure swing can’t draw ✓\./);
});

test('notes and links that cannot work are reported, and plain web links do', async () => {
  const chapter = {
    title: 'Notes',
    markdown:
      'One.[^a] Two.[^gone] `[^code]` [Site](http://example.com) [Mail](mailto:a@example.com)',
    footnotes: [
      { id: 'a', text: 'Used.' },
      { id: 'b', text: 'Never marked.' },
    ],
  };
  const { warnings, preview } = await buildBook({ title: 'Notes', chapters: [chapter] });
  assert.equal(warnings.length, 2);
  assert.match(warnings[0]!, /\[\^gone\] has no footnote/);
  assert.match(warnings[1]!, /footnote b is never marked/);
  assert.match(preview, /href="http:\/\/example\.com"/);
  assert.match(preview, /href="mailto:a@example\.com"/);
  const twice = [chapter.footnotes[0]!, chapter.footnotes[0]!];
  await assert.rejects(
    buildBook({ title: 'Notes', chapters: [{ ...chapter, footnotes: twice }] }),
    /Footnote IDs must be unique/,
  );
});

test('a book reads well where only Kindle shows it', async () => {
  const figures = [
    {
      id: 'ratio',
      kind: 'equation',
      lhs: 'ratio',
      fraction: { numerator: 'a + b', denominator: '450 nm' },
      suffix: 'squared',
      alt: 'A',
      caption: 'C',
    },
    {
      id: 'curve',
      kind: 'plot',
      xUnit: 'nm',
      xLabels: ['400 violet', '500', '600 red'],
      series: [{ label: 'S', values: [1, 2, 3, 4, 5] }],
      alt: 'A',
      caption: 'C',
    },
  ];
  const markdown = 'Look.\n\n![a](figure:ratio)\n\n![b](figure:curve)';
  const chapters = [
    { title: 'My book', markdown },
    { title: 'Two', markdown: 'More.' },
  ];
  const zip = await JSZip.loadAsync(
    (await buildBook({ title: 'My book', chapters, figures })).bytes,
  );
  const read = (name: string) => zip.file(`EPUB/${name}`)!.async('string');
  assert.match(await read('package.opf'), /<dc:creator>Palim<\/dc:creator>/);
  assert.equal((await read('nav.xhtml')).match(/>My book</g)!.length, 1);
  const words = await read('figures.xhtml');
  assert.match(words, /ratio = \(\(a \+ b\) \/ 450 nm\) squared/);
  assert.match(words, />450<[\s\S]*>550</);
});
