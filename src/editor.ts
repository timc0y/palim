import MarkdownIt from 'markdown-it';
import type { Book, Figure } from './schema.js';

// An editor's first read: fixed rules, no model. It points at places in the manuscript and
// says what to do about them. The author decides, so nothing here blocks a book.

const NOTES = 10;
/** Marks a source in the text: a claim followed by [@id]. */
export const CITATION = /\[@([a-z][a-z0-9-]{0,47})\]/g;

interface Block {
  kind: 'paragraph' | 'heading' | 'quote' | 'item' | 'table';
  text: string;
}
interface Draft {
  title: string;
  markdown: string;
  blocks: Block[];
  prose: string[];
  words: number;
}

// Japanese and Chinese put no spaces between words; about two characters make one.
const UNSPACED = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}]/gu;
export const count = (text: string) =>
  Math.ceil((text.match(UNSPACED)?.length ?? 0) / 2) +
  text
    .replace(UNSPACED, ' ')
    .split(/\s+/)
    .filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
const quote = (text: string) => {
  const words = text.trim().split(/\s+/);
  return `“${words.slice(0, 12).join(' ')}${words.length > 12 ? '…' : ''}”`;
};
const list = (names: string[]) =>
  names.length < 3
    ? names.join(' and ')
    : `${names.slice(0, 3).join(', ')}${names.length > 3 ? ' and others' : ''}`;
const sentences = (text: string) =>
  text.split(/(?<=[.!?]["”’)]?)\s+(?=["“‘(]?[\p{Lu}\p{N}])/u).filter((part) => count(part) > 0);

function read(chapter: Book['chapters'][number]): Draft {
  const blocks: Block[] = [];
  const open: string[] = [];
  for (const token of new MarkdownIt({ html: false }).parse(chapter.markdown, {})) {
    if (token.type.endsWith('_open')) open.push(token.type.slice(0, -5));
    else if (token.type.endsWith('_close')) open.pop();
    if (token.type !== 'inline') continue;
    const text = (token.children ?? [])
      .map((part) =>
        part.type === 'text' || part.type === 'code_inline'
          ? part.content
          : /break$/.test(part.type)
            ? ' '
            : '',
      )
      .join('')
      .replace(CITATION, '')
      .replace(/\[\^[a-z0-9-]+\]/g, '')
      .trim();
    if (!text) continue;
    const kind = open.includes('heading')
      ? 'heading'
      : open.includes('table')
        ? 'table'
        : open.includes('blockquote')
          ? 'quote'
          : open.includes('list_item')
            ? 'item'
            : 'paragraph';
    blocks.push({ kind, text });
  }
  return {
    ...chapter,
    blocks,
    prose: blocks.filter(({ kind }) => kind === 'paragraph').flatMap(({ text }) => sentences(text)),
    words: blocks.reduce((total, { text }) => total + count(text), 0),
  };
}

/** True when one sentence gives each label of a bar chart together with its value. */
export function saidInProse(figure: Figure, markdown: string): boolean {
  if (figure.kind !== 'bars') return false;
  const plain = (text: string) =>
    ` ${text
      .toLowerCase()
      .replace(/(\d),(?=\d{3})/g, '$1')
      .replace(/\.(?!\d)|[^\p{L}\p{N}.-]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()} `;
  const said = markdown
    .replace(/```[\s\S]*?```|!\[[^\]]*\]\([^)]*\)/g, '')
    .split(/(?<=[.!?])\s+|\n+/)
    .map(plain);
  // People shorten a label in a sentence, so half of its longer words are enough.
  const named = (text: string, label: string) => {
    const words = plain(label).trim().split(' ');
    const main = words.filter((word) => word.length > 3);
    const wanted = main.length ? main : words;
    return wanted.filter((word) => text.includes(` ${word} `)).length * 2 >= wanted.length;
  };
  return figure.data.every(({ label, value }) =>
    said.some((text) => text.includes(` ${value} `) && named(text, label)),
  );
}

/** A diagram that only runs from one box to the next. */
function straightLine(figure: Figure): boolean {
  const edges =
    figure.kind === 'graph'
      ? figure.edges.map(({ from, to }) => [from, to])
      : figure.kind === 'mermaid' && /^\s*(?:flowchart|graph)\b/.test(figure.source)
        ? Array.from(
            figure.source.matchAll(
              /^\s*(\w+)[^\n]*?(?:-->|---|==>|-\.->)(?:\|[^|\n]*\|)?\s*(\w+)/gm,
            ),
            ([, from, to]) => [from!, to!],
          )
        : [];
  if (edges.length < 2 || (figure.kind === 'mermaid' && /-->[^\n]*-->/.test(figure.source)))
    return false;
  const once = (side: number) => new Set(edges.map((edge) => edge[side])).size === edges.length;
  const ends = new Set(edges.map(([, to]) => to));
  return once(0) && once(1) && edges.some(([from]) => !ends.has(from!));
}

const EMPTY_TITLE =
  /^(?:introduction|overview|background|conclusions?|summary|key takeaways|final thoughts|getting started|the basics|next steps|wrapping up)$/i;
const ABOUT_ITSELF =
  /^(?:welcome to|in this (?:book|guide|chapter|section)|this (?:book|guide|chapter|section) (?:will|is|covers|explains|explores|looks))/i;
const STOCK =
  /\b(?:delve|game.changer|it(?:'|’)s (?:important|worth) (?:to note|noting)|in today(?:'|’)s|unlock|at the end of the day|when it comes to|dive (?:in|into|deep)|tapestry|look no further|the good news|here(?:'|’)s the thing|simply put)\b/gi;
const TURN =
  /\b(?:is|are|was|were|it(?:'|’)s|that(?:'|’)s)(?:n(?:'|’)t| not)(?: just| only| about)? [^.;:!?]{2,60}(?:[,;.—–-]+) ?(?:it(?:'|’)s|it is|they(?:'|’)re|they are|that(?:'|’)s) /gi;
const FIGURE =
  /(?:[£$€]\s?\d|\b\d[\d,.]*\s?(?:%|per cent|percent|million|billion|kWh|°C|km|kg)|\b(?:1[5-9]|20)\d\d\b)/g;

/** Specific suggestions for a better second draft, the most useful first. */
export function editorNotes(book: Book): string[] {
  const chapters = book.chapters.map(read);
  const total = chapters.reduce((sum, { words }) => sum + words, 0);
  if (total < 150) return [];
  const notes: string[] = [];
  const english = new Intl.Locale(book.language).language === 'en';
  const named = (test: (chapter: Draft) => boolean) =>
    chapters.filter(test).map(({ title }) => `“${title}”`);

  // What the reader can check.
  const cited = new Set(
    Array.from(JSON.stringify([book.chapters, book.figures]).matchAll(CITATION), (m) => m[1]!),
  );
  // A chapter's claims may be cited in its notes or in the figures it shows.
  const support = new Map(
    book.chapters.map(({ title, markdown, footnotes }) => [
      title,
      JSON.stringify([
        markdown,
        footnotes,
        book.figures.filter(({ id }) => markdown.includes(`(figure:${id})`)),
      ]),
    ]),
  );
  const loose = book.sources.filter(({ id }) => !id || !cited.has(id));
  const unsupported = named(({ title, blocks }) => {
    const claims = blocks.reduce((n, { text }) => n + (text.match(FIGURE)?.length ?? 0), 0);
    return claims >= 3 && !/\[@|\]\(https:/.test(support.get(title)!);
  });
  if (!book.sources.length && unsupported.length)
    notes.push(
      `${list(unsupported)}: gives figures or dates, and the book has no sources. Open a source for each, add it to sources with an id, and mark the claim with [@id].`,
    );
  else if (unsupported.length)
    notes.push(
      `${list(unsupported)}: gives figures or dates without saying where they come from. Mark each with [@id] from sources.`,
    );
  if (loose.length && !(loose.length === book.sources.length && unsupported.length))
    notes.push(
      `${loose.length} of ${book.sources.length} sources ${loose.length === 1 ? 'is' : 'are'} never cited, such as ${quote(loose[0]!.title)}. Give each an id and mark what it supports with [@id], or call it further reading in its note.`,
    );
  const hosts = new Set(book.sources.map(({ url }) => new URL(url).host));
  if (book.sources.length >= 3 && hosts.size === 1)
    notes.push(`Every source is on ${[...hosts][0]}. Check the main claims somewhere independent.`);

  // Shape.
  const thin = named(({ words }) => words < 150);
  if (chapters.length >= 3 && thin.length)
    notes.push(
      `${list(thin)}: under 150 words. Give it something only it can say, or fold it into its neighbour.`,
    );
  const stubs = chapters.flatMap(({ title, blocks }) => {
    const heads = blocks.flatMap(({ kind }, at) => (kind === 'heading' ? [at] : []));
    const short = heads.filter((at, i) => {
      const section = blocks.slice(at + 1, heads[i + 1] ?? blocks.length);
      return section.reduce((n, { text }) => n + count(text), 0) < 45;
    });
    return heads.length >= 3 && short.length > heads.length / 2 ? [`“${title}”`] : [];
  });
  if (stubs.length)
    notes.push(
      `${list(stubs)}: most sections are only a line or two, so it reads like slides. Merge them and let paragraphs carry the argument.`,
    );
  const listed = named(({ blocks, words }) => {
    const items = blocks.reduce((n, { kind, text }) => n + (kind === 'item' ? count(text) : 0), 0);
    return words >= 150 && items > words * 0.5;
  });
  if (listed.length)
    notes.push(
      `${list(listed)}: more than half is lists. Keep lists for steps and things to tick off, and explain the rest in paragraphs.`,
    );
  const long = chapters.flatMap(({ blocks }) =>
    blocks.filter(({ kind, text }) => kind === 'paragraph' && count(text) > 140),
  );
  if (long.length)
    notes.push(
      `${long.length === 1 ? 'One paragraph fills' : `${long.length} paragraphs fill`} more than a phone screen, starting ${quote(long[0]!.text)}. Break it where the idea turns.`,
    );

  // Figures.
  for (const figure of book.figures) {
    const home = book.chapters.find(({ markdown }) => markdown.includes(`(figure:${figure.id})`));
    if (home && saidInProse(figure, home.markdown))
      notes.push(
        `Figure ${figure.id}: the text already gives every number in it. Draw something the words can't show, or cut the sentence down to the one number that matters.`,
      );
    if (straightLine(figure))
      notes.push(
        `Figure ${figure.id}: the boxes only run in a line. A numbered list says that better. Keep a diagram for branches, loops or things happening together.`,
      );
  }

  // Voice. These patterns are English.
  if (english) {
    const empty = named(({ title }) => EMPTY_TITLE.test(title.trim()));
    if (empty.length)
      notes.push(`${list(empty)}: the title could belong to any book. Name what the chapter says.`);
    const throat = chapters.flatMap(({ blocks }) =>
      blocks.slice(0, 1).filter(({ text }) => ABOUT_ITSELF.test(text)),
    );
    if (throat.length)
      notes.push(
        `${quote(throat[0]!.text)} talks about the book. Open with the thing itself: a scene, a problem or a surprising fact.`,
      );
    const choppy = chapters.flatMap(({ title, prose }) => {
      const lengths = prose.map(count);
      const short = lengths.filter((n) => n <= 8).length / lengths.length;
      const mean = lengths.reduce((a, b) => a + b, 0) / lengths.length;
      return prose.length >= 10 && (short > 0.5 || mean < 9)
        ? [{ title: `“${title}”`, share: Math.round(short * 100), mean: Math.round(mean) }]
        : [];
    });
    if (choppy.length)
      notes.push(
        `${list(choppy.map(({ title }) => title))}: sentences average ${choppy[0]!.mean} words and ${choppy[0]!.share}% are eight or fewer, so it sounds clipped. Join the ones that depend on each other and vary the length.`,
      );
    const endings = chapters.filter(({ blocks }) => {
      const last = blocks.at(-1);
      if (!last) return false;
      const parts = sentences(last.text);
      return last.kind === 'quote'
        ? count(last.text) <= 20
        : last.kind === 'paragraph' && parts.length <= 2 && parts.every((part) => count(part) <= 7);
    });
    if (endings.length >= 2)
      notes.push(
        `${endings.length} chapters end on a slogan, such as ${quote(endings[0]!.blocks.at(-1)!.text)}. End where the explanation ends.`,
      );
    const all = chapters.flatMap(({ blocks }) => blocks.map(({ text }) => text)).join('\n');
    const stock = [...new Set(Array.from(all.matchAll(STOCK), ([m]) => m.toLowerCase()))];
    if (stock.length >= 2)
      notes.push(
        `Stock phrases: ${list(stock.map((phrase) => `“${phrase}”`))}. Say the plain thing.`,
      );
    const turns = Array.from(all.matchAll(TURN), ([m]) => m);
    if (turns.length >= 3)
      notes.push(
        `“It isn’t this, it’s that” appears ${turns.length} times, such as ${quote(turns[0]!)}. Say what it is.`,
      );
    const unexplained = [...new Set(all.match(/\b[A-Z]{3,6}\b/g) ?? [])].filter(
      (name) =>
        all.split(new RegExp(`\\b${name}\\b`)).length > 2 &&
        !new RegExp(
          `\\(${name}(?:-\\w+)?\\)|\\b${name}s? \\(|\\b${name},? (?:is|means|stands|short|or)\\b|\\b${name}, (?:the|a|an|which)\\b|\\b(?:called|known as|or) ${name}\\b`,
        ).test(all) &&
        !['ISO', 'USB', 'PDF', 'EPUB', 'BBC', 'USA', 'NASA', 'HTML', 'HTTP', 'JSON'].includes(name),
    );
    if (unexplained.length)
      notes.push(
        `${list(unexplained)}: used without being spelled out. Explain it the first time.`,
      );
  }

  const seen = new Map<string, string>();
  for (const { title, prose } of chapters)
    for (const sentence of prose) {
      const key = sentence.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '');
      if (count(sentence) < 7) continue;
      if (seen.has(key)) {
        notes.push(`${quote(sentence)} appears twice. Keep it where it matters most.`);
        break;
      }
      seen.set(key, title);
    }
  return notes.slice(0, NOTES);
}
