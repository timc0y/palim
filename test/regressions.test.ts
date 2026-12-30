import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { authRoute, returnPath, session } from '../src/auth.js';
import { buildBook } from '../src/book.js';
import { mcpFetch } from '../src/mcp.js';
import { coverSvg, renderFigureSvg } from '../src/figures.js';
import { rasterize } from '../src/raster.js';
import { BookSchema, LIMITS } from '../src/schema.js';
import { reportCapacity } from '../src/status.js';
import { printMaths } from '../public/maths.js';
import { fixture, pdf, sampleImage } from './helpers.js';

// Each of these reproduces a defect found by review before the fix beside it.

const DAY = 86_400_000;
const pngSize = (png: Uint8Array) => {
  const view = new DataView(png.buffer, png.byteOffset);
  return { width: view.getUint32(16), height: view.getUint32(20) };
};

test('a return path cannot leave the site through dot segments', () => {
  for (const path of ['/.//evil.example/x', '/a/..//evil.example', '//evil.example', '/\\evil'])
    assert.equal(returnPath(path), '/app', path);
  assert.equal(returnPath('/authorize?client_id=a'), '/authorize?client_id=a');
});

test('a session ends seven days after sign-in, however often it is used', async (t) => {
  const f = await fixture();
  const headers = { Cookie: await f.session('alice') };
  const read = () => session(new Request(f.env.ORIGIN, { headers }), f.env);
  const expiry = () =>
    String(f.sql.prepare('SELECT expiresAt FROM auth_sessions').get()!.expiresAt);
  const first = expiry();
  const start = Date.now();
  t.mock.timers.enable({ apis: ['Date'], now: start + 6.5 * DAY });
  assert.equal(await read(), 'alice');
  assert.equal(expiry(), first, 'using a session does not extend it');
  t.mock.timers.setTime(start + 7 * DAY + 60_000);
  assert.equal(await read(), null);
});

test('a client opening an event stream is told there is none', async () => {
  const f = await fixture();
  const request = new Request(f.env.ORIGIN + '/mcp', { headers: { Accept: 'text/event-stream' } });
  const response = await Promise.race([
    mcpFetch(request, f.env, 'alice', ['books:read']),
    new Promise<null>((resolve) => setTimeout(resolve, 1000, null)),
  ]);
  assert.equal(response?.status, 405);
  assert.equal(response.headers.get('Allow'), 'POST');
});

test('deleting an account removes a file that finishes uploading meanwhile, and its mail identity', async () => {
  const f = await fixture();
  const first = await f.palim.upload('alice', pdf(), 'first.pdf');
  await f.palim.send('alice', first.artifactId);
  const remove = f.env.BOOKS.delete.bind(f.env.BOOKS);
  let late = false;
  f.env.BOOKS.delete = async (keys) => {
    await remove(keys);
    if (late) return;
    late = true;
    await f.palim.upload('alice', pdf(), 'late.pdf');
  };
  await f.palim.deleteAccount('alice');
  assert.deepEqual([...f.objects.keys()], []);
  const attempts = f.sql.prepare('SELECT owner FROM mail_attempts').all();
  assert.equal(attempts.length, 1, 'the shared sending limit still counts it');
  assert.equal(attempts[0]!.owner, null);
});

test('a storage fault does not keep expired records alive', async () => {
  const f = await fixture();
  await f.palim.upload('alice', pdf(), 'a.pdf');
  f.setTime(f.clock() + 3 * 86_400);
  f.env.BOOKS.delete = async () => {
    throw new Error('storage unavailable');
  };
  await assert.rejects(f.palim.cleanup(), /storage unavailable/);
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM operations').get()!.n, 0);
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM artifacts').get()!.n, 1, 'kept for retry');
});

test('capacity logs count only accounts made today', async (t) => {
  const f = await fixture();
  await f.session('alice');
  const logged: Record<string, unknown>[] = [];
  t.mock.method(console, 'info', (entry: Record<string, unknown>) => logged.push(entry));
  t.mock.method(console, 'warn', (entry: Record<string, unknown>) => logged.push(entry));
  const madeOn = (date: Date) =>
    f.sql.prepare('UPDATE auth_users SET createdAt=?').run(date.toISOString());
  madeOn(new Date('2020-01-01'));
  await reportCapacity(f.env);
  madeOn(new Date());
  await reportCapacity(f.env);
  assert.deepEqual(
    logged.map((entry) => entry.registrationsToday),
    [0, 1],
  );
});

test('the manuscript limit counts characters, not JSON escapes', () => {
  const chapters = (size: number) =>
    Array.from({ length: 5 }, (_, i) => ({ title: `Part ${i}`, markdown: '"\n'.repeat(size / 2) }));
  const book = { title: 'Quotes', language: 'en' };
  assert.ok(JSON.stringify(chapters(45_000)).length > LIMITS.manuscript);
  assert.equal(BookSchema.safeParse({ ...book, chapters: chapters(45_000) }).success, true);
  assert.equal(BookSchema.safeParse({ ...book, chapters: chapters(50_000) }).success, false);
  // A full-length Japanese manuscript, escaped by the client, still fits the request.
  assert.ok(LIMITS.manuscriptBytes >= '\\u6f22'.length * LIMITS.manuscript);
});

test('a long, narrow drawing keeps its shape within the pixel budget', async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="1720"/>';
  const { width, height } = pngSize(await rasterize(svg));
  assert.ok(height <= 5200, `${height}`);
  assert.ok(Math.abs(height / width - 17.2) < 0.2, 'not squashed');
});

test('markdown cannot smuggle characters XML forbids, or a dead figure link', async () => {
  const chapter = (markdown: string) => ({
    title: 'Test',
    language: 'en',
    chapters: [{ title: 'One', markdown }],
  });
  const book = await buildBook(chapter('Before&#12;after and &#1; more.'));
  const zip = await JSZip.loadAsync(book.bytes);
  const page = await zip.file('EPUB/chapter-1.xhtml')!.async('text');
  assert.doesNotMatch(page, /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/);
  assert.match(page, /Beforeafter/);
  await assert.rejects(buildBook(chapter('[see](figure:missing)')), /Place a figure with/);
});

test('one image repeated many times cannot build an enormous preview', async () => {
  const assetId = '00000000-0000-4000-8000-000000000009';
  const source = sampleImage();
  // Valid pixels followed by padding, so the file is large and cheap to make.
  const bytes = new Uint8Array(4 * 1024 * 1024);
  bytes.set(source);
  const image = { id: 'photo', kind: 'image', alt: 'A photo', caption: 'A photo.', assetId };
  const book = (times: number) =>
    buildBook(
      {
        title: 'Repeats',
        language: 'en',
        chapters: [{ title: 'One', markdown: '![Photo](figure:photo)\n\n'.repeat(times) }],
        figures: [image],
      },
      new Map([[assetId, { bytes, type: 'image/png' as const }]]),
    );
  assert.ok((await book(2)).preview.length > 0);
  await assert.rejects(book(12), /appears too many times/);
});

test('sign-out sends people back to this site only', async () => {
  const f = await fixture();
  const response = await authRoute(
    new Request(f.env.ORIGIN + '/auth/logout?returnTo=/.//evil.example/x', {
      method: 'POST',
      headers: { Origin: f.env.ORIGIN, Cookie: await f.session('alice') },
    }),
    f.env,
  );
  assert.equal(response!.headers.get('Location'), '/app');
});

const about = { id: 'f', alt: 'A figure', caption: 'What it shows.' };
const book = (markdown: string, extra: object = {}) =>
  BookSchema.parse({ title: 'Test', chapters: [{ title: 'One', markdown }], ...extra });
const lettering = (svg: string) =>
  Array.from(svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g), ([, text]) => text);

test('a French chart can draw a number in the thousands', async () => {
  const built = await buildBook(
    book('![Rent](figure:f)', {
      language: 'fr',
      figures: [
        {
          ...about,
          kind: 'bars',
          unit: '€ par an',
          data: [{ label: 'Loyer', value: 12500 }],
          source: 'Relevé',
        },
      ],
    }),
  );
  assert.equal(built.drawings.length, 1);
});

test('a cover leaves out characters it cannot draw instead of printing boxes', async () => {
  const without = new Set(['☕', '커', '피']);
  assert.deepEqual(lettering(coverSvg('Coffee ☕', undefined, undefined, 0, without)), ['Coffee']);
  assert.deepEqual(lettering(coverSvg('커피!', undefined, undefined, 0, without)), []);
  assert.notEqual(
    coverSvg('커피!', undefined, undefined, 0, without),
    coverSvg('피커!', undefined, undefined, 0, without),
    'the drawing still comes from the whole title',
  );
  assert.deepEqual((await buildBook(book('Hi.', { title: 'Cafe\u0301' }))).warnings, []);
});

test('chart and scale labels are left out or given room before a word is split', () => {
  const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const values = months.map((_, i) => i);
  for (const series of [['Rain'], ['Rain', 'Sun']]) {
    const [figure] = book('![x](figure:f)', {
      figures: [
        {
          ...about,
          kind: 'plot',
          xLabels: months,
          series: series.map((label) => ({ label, values })),
        },
      ],
    }).figures;
    const drawn = lettering(renderFigureSvg(figure as never)).filter((text) =>
      /^[A-Z]/.test(text!),
    );
    assert.ok(drawn.includes('Jan') && drawn.includes('Mar'));
    assert.ok(
      drawn.every((text) => [...months, ...series].includes(text!)),
      drawn.join(),
    );
  }
  const [plate] = book('![x](figure:f)', {
    figures: [
      {
        ...about,
        kind: 'anatomy',
        scale: ['Start of file', '16 bytes', '32 bytes', '48 bytes', 'End of file'],
        rows: [{ offset: 'Second floor, north wing', fields: [{ label: 'Head' }] }],
      },
    ],
  }).figures;
  assert.ok(lettering(renderFigureSvg(plate as never)).some((text) => text!.startsWith('Start')));
});

test('a formula with a part that would not be drawn is refused', () => {
  const equation = (parts: object) => () =>
    book('![x](figure:f)', { figures: [{ ...about, kind: 'equation', ...parts }] });
  assert.throws(equation({ expression: 'a + b', suffix: '= 12' }), /stand beside a fraction/);
  assert.throws(
    equation({ expression: 'a', fraction: { numerator: '1', denominator: '2' } }),
    /not both/,
  );
  assert.throws(
    () =>
      book('![x](figure:f)', {
        figures: [
          {
            ...about,
            kind: 'table',
            columns: [{ label: 'a' }, { label: 'b' }],
            rows: [{ cells: ['x', 5] }],
          },
        ],
      }),
    /numbers in quotes/,
  );
});

test('text that would print as code is named in a warning', async () => {
  const { warnings } = await buildBook(
    book(
      'See [part two](#two) and H<sub>2</sub>O, but a < b > c and `<br>` are fine.\n\n[^1]: A note.',
    ),
  );
  assert.equal(warnings.length, 2, warnings.join('\n'));
  assert.match(warnings.join(), /\[part two\]\(#two\), <sub>/);
  assert.match(warnings.join(), /chapter’s footnotes/);
});

test('a citation in a drawn table is cited beside its values, and Japanese lines can break', async () => {
  const built = await buildBook(
    book('個人差が大きいことが知られています[@s]。\n\n![x](figure:f)', {
      language: 'ja',
      sources: [{ id: 's', title: 'S', url: 'https://example.com' }],
      figures: [
        {
          ...about,
          kind: 'table',
          columns: [{ label: 'a' }, { label: 'b' }],
          rows: [{ cells: ['x [@s]', { score: 3 }] }],
        },
      ],
    }),
  );
  const zip = await JSZip.loadAsync(built.bytes);
  const page = (name: string) => zip.file(`EPUB/${name}.xhtml`)!.async('string');
  assert.match(await page('figures'), /<td>x <a [^>]*class="citation"/);
  assert.match(await page('chapter-1'), /知られてい<span class="cited">ます<a /);
});

test('a power after a root or a fraction belongs to all of it', () => {
  assert.equal(printMaths('$\\sqrt{x}^2$'), '(√x)²');
  assert.equal(printMaths('$\\frac{a}{b}^2$'), '(a/b)²');
});

test('a file host that cannot be reached is reported as the file being unavailable', async (t) => {
  const f = await fixture();
  t.mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('connection refused');
  });
  await assert.rejects(
    f.palim.importHostFile('alice', {
      download_url: 'https://files.example.com/a.pdf',
      filename: 'a',
    }),
    { code: 'FILE_UNAVAILABLE' },
  );
});

test('a value between two times of day is given its own time', async () => {
  const positions = async (xLabels: string[], values: number[]) => {
    const built = await buildBook(
      book('![x](figure:f)', {
        figures: [{ ...about, kind: 'plot', xLabels, series: [{ label: 'a', values }] }],
      }),
    );
    const zip = await JSZip.loadAsync(built.bytes);
    const page = await zip.file('EPUB/figures.xhtml')!.async('string');
    return Array.from(page.matchAll(/<tr><td>([^<]+)/g), ([, at]) => at);
  };
  assert.deepEqual(await positions(['11pm', '1am', '3am'], [5, 4, 3, 2, 1]), [
    '11pm',
    '12am',
    '1am',
    '2am',
    '3am',
  ]);
  assert.deepEqual(await positions(['09:00', '10:00'], [1, 2, 3]), ['09:00', '09:30', '10:00']);
  assert.deepEqual(await positions(['1.2', '1.4'], [1, 2, 3]), ['1.2', '1.3', '1.4']);
});

test('a label split in the middle is reported, and a roomy one is not', async () => {
  const plate = (span: number) =>
    buildBook(
      book('![x](figure:f)', {
        figures: [
          {
            ...about,
            kind: 'anatomy',
            rows: [
              { offset: 'Before', fields: [{ label: 'Awake' }, { label: 'Fast asleep', span }] },
            ],
          },
        ],
      }),
    );
  assert.deepEqual((await plate(3)).warnings, []);
  assert.match((await plate(40)).warnings.join(), /splits “Awake” in the middle/);
});

test('an abbreviation spelled out with a suffix counts as explained', async () => {
  const text = (first: string) =>
    `${first} It helps. CBT-I is short. Doctors offer CBT often. ${'The night is long and quiet here. '.repeat(90)}`;
  const notes = async (first: string) => (await buildBook(book(text(first)))).notes.join();
  assert.doesNotMatch(
    await notes('Cognitive behavioural therapy for insomnia (CBT-I).'),
    /without/,
  );
  assert.match(await notes('Ask about CBT today.'), /CBT: used without/);
});
