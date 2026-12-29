import test from 'node:test';
import assert from 'node:assert/strict';
import { languageCode, languageName } from '../public/language.js';
import {
  CHAPTER_LIMIT,
  MANUSCRIPT_LIMIT,
  MAX_CHAPTERS,
  manuscriptWarning,
  parseChapters,
} from '../public/manuscript.js';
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
