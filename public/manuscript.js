import { printMaths } from './maths.js';

// Reading a pasted manuscript: where its chapters start and whether it fits. No page access.

// These match LIMITS and BookSchema in src/schema.ts.
export const MANUSCRIPT_LIMIT = 240000;
export const CHAPTER_LIMIT = 50000;
export const MAX_CHAPTERS = 24;

export function headingExcerpt(heading) {
  const letters = Array.from(heading);
  return letters.length > 32 ? letters.slice(0, 32).join('') + '…' : heading;
}

export function chapterLabel(chapters, index) {
  return chapters.length === 1
    ? 'Chapter 1'
    : `Chapter ${index + 1} “${headingExcerpt(chapters[index].title)}”`;
}

export function manuscriptWarning(length, chapters) {
  if (length > MANUSCRIPT_LIMIT)
    return `This manuscript exceeds ${MANUSCRIPT_LIMIT.toLocaleString()} characters by ${(length - MANUSCRIPT_LIMIT).toLocaleString()}. Shorten it before creating the EPUB.`;
  if (chapters.length > MAX_CHAPTERS)
    return `This manuscript has ${chapters.length} chapters. Combine chapters to stay within ${MAX_CHAPTERS}.`;
  const longHeading = chapters.findIndex((chapter) => chapter.title.length > 160);
  if (longHeading >= 0) {
    const heading = chapters[longHeading].title;
    const excess = heading.length - 160;
    return `Shorten chapter ${longHeading + 1}’s heading “${headingExcerpt(heading)}” by ${excess.toLocaleString()} ${excess === 1 ? 'character' : 'characters'}.`;
  }
  const index = chapters.findIndex((chapter) => chapter.markdown.length > CHAPTER_LIMIT);
  if (index < 0) return '';
  const chapter = chapters[index];
  const name = chapterLabel(chapters, index);
  const excess = chapter.markdown.length - CHAPTER_LIMIT;
  const fix =
    chapters.length === MAX_CHAPTERS
      ? 'Shorten it or move text to another chapter.'
      : 'Shorten it or split it with a new # heading.';
  return `${name} exceeds ${CHAPTER_LIMIT.toLocaleString()} characters by ${excess.toLocaleString()}. ${fix}`;
}

export function remainingCharacters(label, used, limit) {
  const remaining = limit - used;
  if (!remaining) return `${label} is at the ${limit.toLocaleString()}-character limit.`;
  return `${label} · ${remaining.toLocaleString()} ${remaining === 1 ? 'character' : 'characters'} left`;
}

const PICTURE =
  /!\[[^\]\n]{0,500}\](?:\((?:[^()\n]|\([^()\n]*\))*\)|\[[^\]\n]*\])?|<img\b[^<>]*>/gi;
const LINK = /\[([^[\]\n]*)\]\(((?:[^()\n]|\([^()\n]*\))*)\)/g;
// Where a chat app hid its own source links. They point nowhere once pasted.
const CHAT_MARKS =
  /\ue200[^\ue201\n]*\ue201|\u3010[^\u3011\n]*\u2020[^\u3011\n]*\u3011|[\ue000-\uf8ff]/g;
// Characters an EPUB can’t hold. They arrive with text copied from PDFs and terminals.
const UNPRINTABLE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufeff\ufffe\uffff]/g;

/** A heading as plain words: a chapter title is set as text, not Markdown. */
function plainHeading(heading) {
  const plain = heading
    .replace(PICTURE, '')
    .replace(LINK, '$1')
    .replace(CHAT_MARKS, '')
    .replace(UNPRINTABLE, '')
    .replace(/(\*\*|__|~~|`)(?=\S)(.*?\S)\1/g, '$2')
    .replace(/(^|[^\w*])\*(?=[^\s*])([^*]*[^\s*])\*(?![\w*])/g, '$1$2')
    .trim();
  return plain || heading;
}

/** Each line, and the heading it holds if it is one. A line inside a code block never is. */
function readLines(markdown) {
  let fence = null;
  return markdown.split(/\r?\n/).map((line) => {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (marker && marker[1].startsWith(fence) && /^[ \t]*$/.test(marker[2])) fence = null;
      return { line };
    }
    if (marker && (marker[1][0] === '~' || !marker[2].includes('`'))) {
      fence = marker[1];
      return { line };
    }
    const heading = /^\ufeff? {0,3}(#{1,3})([ \t]+.*)$/.exec(line);
    const title = heading?.[2].replace(/[ \t]+#+[ \t]*$/, '').trim();
    return title ? { line, level: heading[1].length, title: plainHeading(title) } : { line };
  });
}

/** The heading level that starts a chapter, or 0 when the text is one chapter. */
function chapterLevel(headings, bookTitle) {
  const at = (level) => headings.filter((heading) => heading.level === level).length;
  const splits = (level) => at(level) > 1 && at(level) < MAX_CHAPTERS;
  const first = headings[0];
  // Chats often open with the title and put every section one level down.
  const titled =
    first?.level === 1 && at(1) === 1 && first.title.toLowerCase() === bookTitle?.toLowerCase();
  if (at(1) && !titled) return 1;
  return [2, 3].find(splits) ?? (titled ? 1 : 0);
}

export function parseChapters(markdown, fallbackTitle, starts) {
  if (markdown.length > MANUSCRIPT_LIMIT) return [];
  const lines = readLines(markdown);
  const headings = lines.filter((line) => line.level);
  const level = chapterLevel(headings, fallbackTitle);
  const chapters = [];
  let nextLine = 0;
  let chapterStart = 0;
  let title = null;
  let buffer = [];
  const flush = () => {
    const text = buffer.join('\n').trim();
    buffer = [];
    if (title === null && !text) return;
    starts?.push(chapterStart);
    chapters.push({
      title: title ?? (fallbackTitle || 'Reading edition').slice(0, 160),
      markdown: text || title,
    });
  };
  for (const entry of lines) {
    // Textarea values use a single LF between lines.
    const lineStart = nextLine;
    nextLine += entry.line.length + 1;
    if (level && entry.level === level) {
      flush();
      chapterStart = lineStart;
      title = entry.title;
    } else if (!(level > 1 && entry.level === 1)) buffer.push(entry.line);
  }
  if (level) {
    flush();
    return chapters;
  }
  // One chapter. A heading that opens it is its title, so don’t print it twice.
  const opening = lines.findIndex(({ line }) => line.trim());
  const heading = lines[opening]?.title?.length <= 160 ? lines[opening] : undefined;
  const rest = lines.filter((entry) => !heading || entry !== heading);
  const text = rest.map(({ line }) => line).join('\n');
  return [
    {
      title: heading?.title || fallbackTitle || 'Reading edition',
      markdown: text.trim() ? text : markdown,
    },
  ];
}

/** Change the prose of some Markdown and leave its code alone. */
function proseOnly(markdown, change) {
  const code = /^ {0,3}(`{3,}|~{3,})[^\n]*(?:\n(?! {0,3}\1)[^\n]*)*(?:\n[^\n]*)?|(`+)[^`\n]+\2/gm;
  let result = '';
  let end = 0;
  for (const match of markdown.matchAll(code)) {
    result += change(markdown.slice(end, match.index)) + match[0];
    end = match.index + match[0].length;
  }
  return result + change(markdown.slice(end));
}

const NOTE = /^\[\^([^\]\s]+)\]:[ \t]*(\S[^\n]*(?:\n(?!\[\^)[ \t]*\S[^\n]*)*)\n?/gm;
const noteId = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .slice(0, 24);

/** Turn Markdown footnotes, wherever they are written, into notes on the chapters that use them. */
function placeNotes(chapters) {
  const notes = new Map();
  for (const { markdown } of chapters)
    proseOnly(markdown, (text) => {
      for (const [, name, note] of text.matchAll(NOTE))
        notes.set(noteId(name), plainHeading(note.replace(/\s+/g, ' ')));
      return text;
    });
  if ([...notes.values()].some((note) => note.length > 600)) return chapters;
  const placed = chapters.map(({ title, markdown }) => {
    const used = new Set();
    const text = proseOnly(markdown, (prose) =>
      prose.replace(NOTE, '').replace(/\[\^([^\]\s]+)\]/g, (mark, name) => {
        const id = noteId(name);
        // A number with no note under it was a link in the chat.
        if (!notes.has(id)) return /^\d+$/.test(name) ? '' : mark;
        used.add(id);
        return `[^${id}]`;
      }),
    ).trim();
    const footnotes = [...used].map((id) => ({ id, text: notes.get(id) }));
    return { title, markdown: text || title, ...(footnotes.length && { footnotes }) };
  });
  return placed.some(({ footnotes }) => footnotes?.length > 24) ? chapters : placed;
}

/**
 * The chapters to print. Pasted chats and web pages carry pictures, links and markup
 * a book can’t hold, so those become plain words. Returns how many pictures were left out.
 */
export function bookChapters(markdown, title) {
  let pictures = 0;
  const readable = (text) =>
    proseOnly(text, (prose) =>
      printMaths(prose)
        .replace(PICTURE, () => (pictures++, ''))
        .replace(LINK, (link, words, address) =>
          /^(?:https?:\/\/[^\s/@]+(?:[/?#]\S*)?|mailto:\S+)(?:\s|$)/i.test(address) ? link : words,
        )
        .replace(CHAT_MARKS, '')
        .replace(/\[@([\w-]+)\]/g, '(@$1)')
        .replace(/^([ \t]*\|.*)$/gm, (row) => row.replace(/<br\s*\/?>/gi, ' '))
        .replace(/<br\s*\/?>/gi, '  \n')
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(
          /<\/?(?:a|b|strong|i|em|u|div|span|p|center|font|details|summary)(?:\s[^<>]*)?>/gi,
          '',
        ),
    )
      .replace(UNPRINTABLE, '')
      .toWellFormed();
  // Settings some editors keep above the text, between two rules.
  const text = markdown.replace(/^\ufeff?---\n(?:[\w-]+:[^\n]*\n|[ \t]+[^\n]*\n)+---(?:\n|$)/, '');
  const chapters = parseChapters(text, title).map((chapter) => ({
    title: chapter.title.toWellFormed(),
    markdown: readable(chapter.markdown).trim() || chapter.title,
  }));
  return { chapters: placeNotes(chapters), pictures };
}
