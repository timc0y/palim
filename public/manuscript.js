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

export function parseChapters(markdown, fallbackTitle, starts) {
  let nextLine = 0;
  let chapterStart = 0;
  if (markdown.length > MANUSCRIPT_LIMIT) return [];
  const lines = markdown.split(/\r?\n/);
  const chapters = [];
  let fence = null;
  let firstSubheading;
  let currentTitle = null;
  let buffer = [];
  const flush = (title) => {
    const text = buffer.join('\n').trim();
    if (title !== null || text) starts?.push(chapterStart);
    if (title !== null) {
      chapters.push({ title, markdown: text || title });
    } else if (text) {
      chapters.push({ title: (fallbackTitle || 'Reading edition').slice(0, 160), markdown: text });
    }
    buffer = [];
  };
  for (const line of lines) {
    // Textarea values use a single LF between lines.
    const lineStart = nextLine;
    nextLine += line.length + 1;
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      buffer.push(line);
      if (marker && marker[1].startsWith(fence) && /^[ \t]*$/.test(marker[2])) fence = null;
      continue;
    }
    if (marker && (marker[1][0] === '~' || !marker[2].includes('`'))) {
      fence = marker[1];
      buffer.push(line);
      continue;
    }
    const heading = /^ {0,3}(#{1,3})([ \t]+.*)$/.exec(line);
    const headingTitle = heading?.[2].replace(/[ \t]+#+[ \t]*$/, '').trim();
    if (headingTitle && heading[1] === '#') {
      flush(currentTitle);
      chapterStart = lineStart;
      currentTitle = headingTitle;
    } else {
      if (headingTitle && !firstSubheading) firstSubheading = headingTitle;
      buffer.push(line);
    }
  }
  flush(currentTitle);
  if (chapters.length > 0 && currentTitle !== null) return chapters;
  return [
    {
      title:
        (firstSubheading && firstSubheading.length <= 160 ? firstSubheading : fallbackTitle) ||
        'Reading edition',
      markdown,
    },
  ];
}
