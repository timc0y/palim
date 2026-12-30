import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';
import { buildBook } from '../src/book.js';
import { editorNotes } from '../src/editor.js';
import { amount, renderFigureSvg } from '../src/figures.js';
import { makeMcp } from '../src/mcp.js';
import { BookSchema, FigureSchema, LIMITS } from '../src/schema.js';
import { fixture, NOW } from './helpers.js';

const base = { id: 'fig', alt: 'What it shows.', caption: 'What to notice.' };
const svg = (figure: object) => {
  const parsed = FigureSchema.parse({ ...base, ...figure });
  assert.ok(parsed.kind !== 'image');
  return renderFigureSvg(parsed);
};
const book = (markdown: string, extra: object = {}) => ({
  title: 'A guide',
  language: 'en',
  chapters: [{ title: 'Bread and heat', markdown }],
  ...extra,
});
const notes = (value: object) => editorNotes(BookSchema.parse(value));
const sources = [
  { id: 'king', title: 'Dough temperature', url: 'https://www.example.com/dough' },
  { id: 'mill', title: 'Flour', url: 'https://example.org/flour' },
];

test('a citation becomes a numbered link to its source, and never inside code', async () => {
  const { bytes, preview } = await buildBook(
    book('Dough ferments faster when warm.[@mill] Write `[@king]` to cite.\n\n![b](figure:fig)', {
      sources,
      figures: [
        {
          ...base,
          kind: 'bars',
          unit: 'Hours',
          caption: 'Rising time [@king].',
          source: 'Measured by the mill [@mill]',
          data: [{ label: 'Warm', value: 4 }],
        },
      ],
    }),
  );
  const zip = await JSZip.loadAsync(bytes);
  const chapter = await zip.file('EPUB/chapter-1.xhtml')!.async('text');
  assert.match(chapter, /href="sources\.xhtml#source-mill"[^>]*>[^<]*2/);
  assert.match(chapter, /<code>\[@king\]<\/code>/);
  assert.match(chapter, /<figcaption>[\s\S]*href="sources\.xhtml#source-king"/);
  assert.match(await zip.file('EPUB/sources.xhtml')!.async('text'), /<li id="source-mill">/);
  // The preview is one page, so a citation has to land on it.
  assert.match(preview, /href="#[^"]*source-mill"/);
  assert.match(preview, /id="[^"]*source-mill"/);
});

test('a citation without a source names the id to add', async () => {
  await assert.rejects(buildBook(book('Warm dough.[@missing]', { sources })), /missing/);
  assert.throws(() => BookSchema.parse(book('Text.', { sources: [sources[0], sources[0]] })));
});

test('checking a book returns its figures and notes, makes nothing and has its own allowance', async () => {
  const f = await fixture();
  const server = makeMcp(f.env, 'alice', ['books:read', 'books:write'], () => NOW);
  const client = new Client({ name: 'check-test', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  await client.connect(b);
  const check = async (value: Record<string, unknown>) =>
    CallToolResultSchema.parse(await client.callTool({ name: 'check_book', arguments: value }));
  try {
    const draft = book('Look.\n\n![b](figure:fig)', {
      figures: [
        {
          ...base,
          kind: 'plot',
          series: [{ label: 'Growth', values: [1, 2, 3] }],
        },
      ],
    });
    const result = await check(draft);
    assert.notEqual(result.isError, true);
    // The cover comes first, then each drawing.
    assert.deepEqual(result.structuredContent!.pictures, ['cover', 'fig']);
    const image = result.content.filter((item) => item.type === 'image')[1];
    assert.ok(image?.type === 'image' && image.mimeType === 'image/png');
    assert.equal(Buffer.from(image.data, 'base64').subarray(1, 4).toString(), 'PNG');
    assert.deepEqual(Object.keys(result.structuredContent!).sort(), [
      'notes',
      'pictures',
      'warnings',
      'wordCount',
    ]);
    assert.equal(f.objects.size, 0);
    assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM artifacts').get()!.n, 0);
    assert.equal(f.sent.length, 0);

    for (let i = 1; i < LIMITS.checks; i++) await f.store.admit('alice', 'check');
    assert.match(JSON.stringify(await check(draft)), /daily book check limit/);
    // Checking never spends a creation.
    assert.equal((await f.palim.create('alice', draft)).generated, true);
  } finally {
    await client.close();
    await server.close();
  }
});

test('the editor points at a place and says what to do', () => {
  const paragraph =
    'Warm dough rises quickly because yeast works faster as the temperature climbs, and a cook who knows the temperature can plan the whole day around it instead of watching the bowl. ';
  const text = paragraph.replace('Warm', 'Cool') + '\n\n' + paragraph.repeat(1);
  const long = [1, 2, 3, 4]
    .map((n) => text.replaceAll('quickly', `quickly on day ${n}`))
    .join('\n\n');
  assert.deepEqual(notes(book(long)), []);
  assert.match(
    notes(book(`${long}\n\nIt took 40% longer in 2019 and cost £3 more.`)).join('\n'),
    /“Bread and heat”: gives figures or dates, and the book has no sources/,
  );
  assert.match(notes(book(long, { sources })).join('\n'), /2 of 2 sources are never cited/);
  const line = {
    ...base,
    kind: 'graph',
    nodes: ['a', 'b', 'c'].map((id) => ({ id, label: id })),
    edges: [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c' },
    ],
  };
  const drawn = `${long}\n\n![x](figure:fig)`;
  assert.match(notes(book(drawn, { figures: [line] })).join('\n'), /only run in a line/);
  const loop = { ...line, edges: [...line.edges, { from: 'c', to: 'a' }] };
  assert.doesNotMatch(notes(book(drawn, { figures: [loop] })).join('\n'), /only run in a line/);
  const titled = { chapters: [{ title: 'Introduction', markdown: long }] };
  assert.match(notes(book('', titled)).join('\n'), /could belong to any book/);
  // The voice rules are English and stay quiet for other languages.
  assert.deepEqual(notes(book('', { ...titled, language: 'fr' })), []);
});

test('chart numbers read as a person would write them', () => {
  assert.equal(amount(1411, '£ a year'), '£1,411');
  assert.equal(amount(-5, '£'), '-£5');
  assert.equal(amount(93, '% of top speed'), '93%');
  assert.equal(amount(1411.5, 'kWh', 'de'), '1.411,5');
  assert.equal(amount(1e300), '1e+300');
  const plot = svg({
    kind: 'plot',
    yUnit: '£ a year',
    series: [{ label: 'Boiler', values: [1000, 1500] }],
    thresholds: [{ at: 1200, label: 'Your bill' }],
  });
  assert.match(plot, />1,500</);
  assert.match(plot, /Your bill · £1,200/);
});

test('figures are drawn narrow enough to read on a phone', () => {
  const width = (figure: object) => Number(/viewBox="0 0 (\d+)/.exec(svg(figure))![1]);
  const plot = { kind: 'plot', series: [{ label: 'A', values: [1, 2] }] };
  assert.ok(width(plot) <= 620);
  const anatomy = (label: string) => ({
    kind: 'anatomy',
    rows: [{ fields: [{ label }, { label: 'end' }, { label: 'end' }, { label: 'end' }] }],
  });
  assert.equal(width(anatomy('brick')), 600);
  // A long word widens the drawing instead of breaking in two.
  assert.ok(width(anatomy('uninterruptible')) > 600);
  assert.match(svg(anatomy('uninterruptible')), />uninterruptible</);
  // Labels sit in their own boxes, so quotes and hashes in them are safe.
  const graph = svg({
    kind: 'graph',
    nodes: [
      { id: 'a', label: 'Sugar "one" #1' },
      { id: 'b', label: 'Gas' },
    ],
    edges: [{ from: 'a', to: 'b' }],
    pins: [{ at: 'b', note: 'Held by gluten' }],
  });
  assert.match(graph, /Held by gluten/);
  assert.match(graph, /Gas \(1\)/);
});

test('numbers at the back carry the axis they were drawn on', async () => {
  const words = async (xLabels?: string[]) => {
    const { bytes } = await buildBook(
      book('Look.\n\n![b](figure:fig)', {
        figures: [
          { ...base, kind: 'plot', xLabels, series: [{ label: 'A', values: [9, 8, 7, 6, 5] }] },
        ],
      }),
    );
    const page = await (await JSZip.loadAsync(bytes)).file('EPUB/figures.xhtml')!.async('text');
    return Array.from(page.matchAll(/<tr><td>([^<]+)<\/td>/g), (m) => m[1]);
  };
  assert.deepEqual(await words(), ['1', '2', '3', '4', '5']);
  assert.deepEqual(await words(['2.0', '3.0', '4.0']), ['2.0', '2.5', '3.0', '3.5', '4.0']);
  assert.deepEqual(await words(['2.0', '4.0']), ['2.0', '2.5', '3.0', '3.5', '4.0']);
  // An uneven or worded axis is never guessed at.
  assert.deepEqual(await words(['1', '16', '64']), ['1', '1 – 16', '16', '16 – 64', '64']);
});

test('a schedule can print when each stage starts and ends', async () => {
  const trace = {
    kind: 'trace',
    unit: 'hours',
    lanes: [{ label: '18°C', start: 12, duration: 6 }],
  };
  assert.match(svg({ ...trace, show: 'range' }), />12–18</);
  assert.match(svg(trace), />6</);
  const figures = [{ ...base, ...trace, show: 'range' }];
  const { bytes } = await buildBook(book('Look.\n\n![b](figure:fig)', { figures }));
  const page = await (await JSZip.loadAsync(bytes)).file('EPUB/figures.xhtml')!.async('text');
  assert.match(page, />End, hours</);
  assert.match(page, />18</);
});

test('a citation stays on the line of the word before it', async () => {
  const { bytes } = await buildBook(book('Salt & "yeast"[@king] rise.[@king][@mill]', { sources }));
  const page = await (await JSZip.loadAsync(bytes)).file('EPUB/chapter-1.xhtml')!.async('text');
  assert.match(page, /<span class="cited">rise\.<a [^>]*>\[1\]<\/a><a [^>]*>\[2\]<\/a><\/span>/);
  assert.match(page, /Salt &amp; /);
});

test('a chart holds everything it draws, and a score stays within its maximum', () => {
  const plot = {
    id: 'p',
    kind: 'plot',
    alt: 'A',
    caption: 'C',
    yRange: [0, 50],
    series: [{ label: 'S', values: [100, 40, 20] }],
  };
  assert.match(FigureSchema.safeParse(plot).error!.issues[0]!.message, /run from 20 to 100/);
  assert.ok(FigureSchema.safeParse({ ...plot, yRange: [0, 100] }).success);
  const table = (score: object) => ({
    id: 't',
    kind: 'table',
    alt: 'A',
    caption: 'C',
    columns: [{ label: 'One' }, { label: 'Two' }],
    rows: [{ cells: ['Tea', score] }],
  });
  assert.equal(FigureSchema.safeParse(table({ score: 8 })).success, false);
  assert.ok(FigureSchema.safeParse(table({ score: 8, max: 10 })).success);
});

test('a timeline of years starts near its first year and prints years as years', () => {
  const figure = FigureSchema.parse({
    id: 'jobs',
    kind: 'trace',
    alt: 'A',
    caption: 'C',
    unit: 'year',
    lanes: [
      { label: 'First', start: 1990, duration: 5 },
      { label: 'Second', start: 1995, duration: 20 },
    ],
  });
  assert.ok(figure.kind === 'trace');
  const svg = renderFigureSvg(figure);
  assert.match(svg, />1990</);
  assert.doesNotMatch(svg, />0<|2002\.5/);
  assert.equal(amount(2015, 'year'), '2015');
  assert.equal(amount(2015, 'km'), '2,015');
});

test('a citation in a caption or a footnote counts, and Japanese is measured in words', () => {
  const body = 'It rose 12% in 1999 and 30% in 2004, by any count. '.repeat(20);
  const sources = ['one', 'two'].map((id) => ({
    id,
    title: id,
    url: `https://${id}.example/`,
  }));
  const notes = editorNotes(
    BookSchema.parse({
      title: 'T',
      chapters: [
        {
          title: 'Rise',
          markdown: `${body}[^n]\n\n![d](figure:bars)`,
          footnotes: [{ id: 'n', text: 'Counted.[@one]' }],
        },
      ],
      figures: [
        {
          id: 'bars',
          kind: 'bars',
          alt: 'A',
          caption: 'C.[@two]',
          unit: '%',
          source: 'S',
          data: [{ label: 'A', value: 1 }],
        },
      ],
      sources,
    }),
  );
  assert.equal(notes.filter((note) => /cited|without saying/.test(note)).length, 0);
  const japanese = '光は波として進みます。'.repeat(60);
  const chapters = ['一', '二', '三'].map((title) => ({ title, markdown: japanese }));
  const read = editorNotes(BookSchema.parse({ title: 'T', language: 'ja', chapters }));
  assert.equal(read.filter((note) => note.includes('under 150 words')).length, 0);
});
