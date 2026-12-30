import test from 'node:test';
import assert from 'node:assert/strict';
import { languageCode, languageName } from '../public/language.js';
import {
  bookChapters,
  CHAPTER_LIMIT,
  MANUSCRIPT_LIMIT,
  MAX_CHAPTERS,
  manuscriptWarning,
  parseChapters,
} from '../public/manuscript.js';
import { buildBook } from '../src/book.js';
import { printMaths } from '../public/maths.js';
import { safeFilename } from '../src/mail.js';
import { BookSchema, LIMITS } from '../src/schema.js';

test('a language can be typed as a name, a code or a suggestion, and nonsense is refused', () => {
  for (const [entered, code] of [
    ['Dutch', 'nl'],
    ['polish', 'pl'],
    ['Hebrew', 'he'],
    ['nl', 'nl'],
    ['en_GB', 'en-GB'],
    ['fr-ca', 'fr-CA'],
  ] as const)
    assert.equal(languageCode(entered), code, entered);
  assert.equal(languageCode('Plain English', [{ name: 'Plain English', code: 'en' }]), 'en');
  for (const nonsense of ['', '  ', 'invalid!', 'gibberish', 'zz']) {
    assert.equal(languageCode(nonsense), undefined, nonsense);
  }
  assert.equal(languageName('en-GB'), 'British English');
});

test('headings start chapters, except inside code, and each start points at its line', () => {
  const text = 'Intro\n# One\nBody\n```\n# not a chapter\n```\n# Two ##\nEnd';
  const starts: number[] = [];
  const chapters = parseChapters(text, 'My book', starts);
  assert.deepEqual(
    chapters.map(({ title }) => title),
    ['My book', 'One', 'Two'],
  );
  assert.match(chapters[1]!.markdown, /# not a chapter/);
  assert.deepEqual(
    starts.slice(1).map((at) => text.slice(at).split('\n')[0]),
    ['# One', '# Two ##'],
  );
});

test('the editor and the server agree on what fits', () => {
  assert.equal(MANUSCRIPT_LIMIT, LIMITS.manuscript);
  const accepted = (chapters: { title: string; markdown: string }[]) =>
    BookSchema.safeParse({ title: 'Fits', language: 'en', chapters }).success;
  const chapter = (length: number) => ({ title: 'A', markdown: '"'.repeat(length) });
  for (const chapters of [
    [chapter(CHAPTER_LIMIT)],
    [chapter(CHAPTER_LIMIT + 1)],
    Array.from({ length: MAX_CHAPTERS }, () => chapter(10)),
    Array.from({ length: MAX_CHAPTERS + 1 }, () => chapter(10)),
  ]) {
    const length = chapters.reduce((n, { markdown }) => n + markdown.length, 0);
    assert.equal(manuscriptWarning(length, chapters) === '', accepted(chapters));
  }
});

const titles = (text: string) => parseChapters(text, 'My book').map(({ title }) => title);

test('chapters start at the level a chat uses for its sections', () => {
  assert.deepEqual(titles('Hello\n\n## One\na\n\n## Two\nb'), ['My book', 'One', 'Two']);
  assert.deepEqual(titles('# My Book\n\n## One\na\n\n## Two\nb'), ['One', 'Two']);
  assert.deepEqual(titles('# Part\n\n## One\na\n\n## Two\nb'), ['Part']);
  assert.deepEqual(titles('# **Bold** and [linked](https://example.com)\na'), ['Bold and linked']);
  const [only, ...rest] = parseChapters('## Only\n\nBody', 'My book');
  assert.deepEqual(rest, []);
  assert.equal(only!.title, 'Only');
  assert.equal(only!.markdown.trim(), 'Body');
});

test('a pasted chat becomes a book, whatever markup came with it', async () => {
  const text = [
    '![Cat](https://example.com/a.png)',
    '',
    'See [here](/local), [there](https://example.com/x_(y)) and [@someone].',
    'A fact.\u30104\u2020source\u3011 Another \ue200cite\ue202turn0search1\ue201claim[^A 1].\u000c',
    'One<br>two <span class="x">three</span>, if a < b.',
    '',
    '```',
    '![kept](https://example.com/b.png) <br> [@kept]',
    '```',
    '',
    'Noted[^note_1].',
    '',
    '[^note_1]: A **short** note.',
  ].join('\n');
  const { chapters, pictures } = bookChapters(text, 'My book');
  assert.equal(pictures, 1);
  const { markdown, footnotes } = chapters[0]! as (typeof chapters)[0] & { footnotes?: unknown };
  assert.deepEqual(footnotes, [{ id: 'note-1', text: 'A short note.' }]);
  assert.match(
    markdown,
    /^See here, \[there\]\(https:\/\/example\.com\/x_\(y\)\) and \(@someone\)\./,
  );
  assert.match(markdown, /A fact\. Another claim/);
  assert.match(markdown, /two three, if a < b\./);
  assert.match(markdown, /!\[kept\]\(https:\/\/example\.com\/b\.png\) <br> \[@kept\]/);
  assert.match(markdown, /Noted\[\^note-1\]\.$/);
  await buildBook({ title: 'My book', language: 'en', chapters });
});

test('a file is named in words, and a long title ends on one', () => {
  const name = (title: string) => safeFilename(title, 'application/epub+zip');
  assert.equal(name("What's next: tea, or coffee?"), 'What’s next tea, or coffee.epub');
  assert.equal(name('🚀'), 'reading.epub');
  assert.equal(name('../../etc'), 'etc.epub');
  assert.match(name('Several ordinary words '.repeat(8)), /(Several|ordinary|words)\.epub$/);
});

test('maths from a chat prints as maths, and prices stay prices', () => {
  for (const [written, printed] of [
    ['$x^2$ and \\(a_1 \\leq b\\)', 'x² and a₁ ≤ b'],
    ['\\[x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}\\]', 'x = (-b ± √(b²-4ac))/(2a)'],
    ['CO$_2$ and $\\alpha$', 'CO₂ and α'],
    ['It costs $5 now and $10 later.', 'It costs $5 now and $10 later.'],
    ['From $5/kg to $10/kg', 'From $5/kg to $10/kg'],
    ['$x^{ab}$', '$x^{ab}$'],
  ] as const)
    assert.equal(printMaths(written), printed);
  const { chapters } = bookChapters(
    '`$x^2$` then $x^2$ and [a](https://medium.com/@me/b)[^3]',
    'T',
  );
  assert.equal(chapters[0]!.markdown, '`$x^2$` then x² and [a](https://medium.com/@me/b)');
});
