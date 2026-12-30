import { OPENER, openerArt, openerTurns } from '../public/cover-art.js';
import JSZip from 'jszip';
import MarkdownIt from 'markdown-it';
import { CITATION, count, editorNotes, saidInProse } from './editor.js';
import { BookSchema, LIMITS, type Book, type Figure } from './schema.js';
import { escapeXml as e, unescapeXml, xhtml, parseXml } from './xml.js';
import { base64, sha256 } from './bytes.js';
import {
  brokenWords,
  renderFigureSvg,
  viewSize,
  amount,
  equationParts,
  coverSvg,
  palimMark,
  type Asset,
} from './figures.js';
import { invariant, PalimError } from './errors.js';
import { imageInfo } from './image.js';
import { canEmail, safeFilename } from './mail.js';
import { rasterize, undrawable } from './raster.js';
import { BOOK_CSS, PREVIEW_CSS, PALIM_PALETTE } from './book-styles.js';

const dataUrl = (type: string, bytes: Uint8Array) => `data:${type};base64,${base64(bytes)}`;

interface BuiltBook {
  bytes: Uint8Array;
  source: string;
  preview: string;
  cover: Uint8Array;
  filename: string;
  hash: string;
  wordCount: number;
  warnings: string[];
  /** Suggestions from the editor for a better second draft. */
  notes: string[];
  /** The figures Palim drew, for an author who wants to look at them. */
  drawings: { id: string; bytes: Uint8Array }[];
}

type SectionLink = { title: string; id: string; children: SectionLink[] };
type ContentsEntry = { title: string; href: string; sections?: SectionLink[] };

function sectionList(sections: SectionLink[] | undefined, href: string, hidden = false): string {
  if (!sections?.length) return '';
  return `<ol class="sections"${hidden ? ' hidden="hidden"' : ''}>${sections.map((section) => `<li><a href="${href}#${section.id}">${e(section.title)}</a>${sectionList(section.children, href)}</li>`).join('')}</ol>`;
}

type Column = { label: string; align?: 'left' | 'right' };

function dataTable(columns: Column[], rows: string[][]): string {
  const side = (at: number) => (columns[at]!.align === 'right' ? ' style="text-align:right"' : '');
  const wide = columns.length >= 4;
  const name = (at: number) =>
    wide ? ` data-label="${e(columns[at]!.label.replace(CITATION, '').trim())}"` : '';
  return [
    `<table${wide ? ' class="wide-data"' : ''}><thead><tr>`,
    ...columns.map((column, at) =>
      column.label ? `<th scope="col"${side(at)}>${e(column.label)}</th>` : '<td></td>',
    ),
    '</tr></thead><tbody>',
    ...rows.map(
      (cells) =>
        `<tr>${cells.map((cell, at) => `<td${side(at)}${name(at)}>${e(cell)}</td>`).join('')}</tr>`,
    ),
    '</tbody></table>',
  ].join('');
}

/** A table of words stays text, so it grows and changes colour with the rest of the page. */
function textTable(figure: Figure): string {
  if (figure.kind !== 'table') return '';
  const rows = figure.rows.map(({ cells }) => cells.filter((cell) => typeof cell === 'string'));
  return rows.every((cells) => cells.length === figure.columns.length)
    ? dataTable(figure.columns, rows)
    : '';
}

/** Times of day between the ones on the axis, written the same way, so 11pm and 1am have midnight between them. */
function clockTimes(count: number, labels: string[]): string[] | null {
  const parts = labels.map((label) => /^(\d{1,2})(?:([:.])(\d{2}))?(\s*)([ap]m)?$/i.exec(label));
  if (count < 2 || parts.some((part) => !part || (!part[5] && part[2] !== ':'))) return null;
  const minutes = parts.map((part) => {
    const [, hour, , minute = 0, , half] = part!;
    return (
      (Number(hour) % (half ? 12 : 24)) * 60 + Number(minute) + (/p/i.test(half ?? '') ? 720 : 0)
    );
  });
  const ahead = (from: number, to: number) => (to - from + 1440) % 1440 || 1440;
  const step = ahead(minutes[0]!, minutes[1]!);
  const each = (step * (labels.length - 1)) / (count - 1);
  if (minutes.some((at, i) => i && ahead(minutes[i - 1]!, at) !== step) || each % 1) return null;
  const colon = parts.find((part) => part![2])?.[2] ?? ':';
  const [, first, , , gap, half] = parts[0]!;
  return Array.from({ length: count }, (_, i) => {
    const at = (minutes[0]! + i * each) % 1440;
    const hour = Math.floor(at / 60);
    const minute = String(at % 60).padStart(2, '0');
    if (!half) return `${String(hour).padStart(first!.length, '0')}:${minute}`;
    const suffix = hour < 12 ? 'am' : 'pm';
    return `${hour % 12 || 12}${at % 60 ? colon + minute : ''}${gap}${/P|A/.test(half) ? suffix.toUpperCase() : suffix}`;
  });
}

/** What the axis says under each value. Labels can be fewer than values, spread evenly along it. */
function axisPositions(count: number, labels?: string[]): string[] {
  if (!labels) return Array.from({ length: count }, (_, i) => String(i + 1));
  const times = clockTimes(count, labels);
  if (times) return times;
  const bare = labels.map((label) => label.replace(/,(?=\d{3})/g, ''));
  // A word may name the ends of a scale of numbers: “400 violet, 500, 600, 700 red”.
  const scale = bare.some((label) => /^-?[\d.]+$/.test(label));
  const numbers = bare.map((label) =>
    Number((scale ? /^-?[\d.]+(?= |$)/.exec(label)?.[0] : label) || NaN),
  );
  const step = numbers[1]! - numbers[0]!;
  const even = numbers.every(
    (n, i) => i === 0 || Math.abs(n - numbers[i - 1]! - step) < Math.abs(step) * 1e-6,
  );
  const places = (text: string) => /\.(\d+)/.exec(text)?.[1]!.length ?? 0;
  const least = Math.max(...labels.map(places));
  const written = (value: number) => {
    const whole = String(Math.trunc(Math.abs(value))).length;
    const short = String(Number(value.toPrecision(Math.max(4, whole + least))));
    return places(short) < least ? Number(short).toFixed(least) : short;
  };
  return Array.from({ length: count }, (_, i) => {
    const at = count > 1 ? (i * (labels.length - 1)) / (count - 1) : 0;
    const before = Math.floor(at + 1e-9);
    if (Math.abs(at - before) < 1e-6) return labels[before]!;
    return even ? written(numbers[0]! + at * step) : `${labels[before]} – ${labels[before + 1]}`;
  });
}

// The numbers behind a drawing, at the reader's own text size. They come from the
// manuscript, never from rounded chart labels or image pixels.
function figureValues(figure: Figure, language: string): string {
  const right = (label: string): Column => ({ label, align: 'right' });
  const marks = (unit: string, points: { label: string; at: number }[] = []) =>
    points.length
      ? dataTable(
          [{ label: 'Marked' }, right(unit || 'At')],
          points.map(({ label, at }) => [label, amount(at, unit, language)]),
        )
      : '';
  switch (figure.kind) {
    case 'bars':
      return dataTable(
        [{ label: '' }, right(figure.unit)],
        figure.data.map(({ label, value }) => [label, amount(value, figure.unit, language)]),
      );
    case 'table':
      return dataTable(
        figure.columns,
        figure.rows.map(({ cells }) =>
          cells.map((cell) =>
            typeof cell === 'string'
              ? cell
              : 'score' in cell
                ? `${cell.score} / ${cell.max}`
                : cell.sparkline.join(' · '),
          ),
        ),
      );
    case 'equation': {
      const { left, fraction, right: after, grouped } = equationParts(figure);
      // One line. Kindle breaks a stacked fraction out of its sentence.
      const whole = (part: string) => (/[+\-−±·×÷*/]/.test(part) ? `(${part})` : part);
      const formula = fraction
        ? e(
            `${left} ${grouped ? '(' : ''}${whole(fraction.numerator)} / ${whole(fraction.denominator)}${grouped ? ')' : ''} ${after}`,
          )
        : e(left);
      const terms = figure.terms?.map((term) => `<li>${e(term.label)}</li>`).join('');
      return (
        `<p class="formula" dir="ltr">${formula}</p>` +
        (terms ? `<ul class="formula-terms">${terms}</ul>` : '')
      );
    }
    case 'plot': {
      const { series, xLabels, xUnit = '', yUnit } = figure;
      const number = (value: number) => amount(value, yUnit, language);
      const samples = series[0]!.values.map((_, i) => i);
      const positions = axisPositions(samples.length, xLabels);
      // Three lines to a table still fit a phone.
      const groups = Array.from({ length: Math.ceil(series.length / 3) }, (_, i) =>
        series.slice(i * 3, i * 3 + 3),
      );
      return [
        yUnit ? `<p>${e(yUnit)}</p>` : '',
        ...groups.map((group) =>
          dataTable(
            [{ label: xUnit }, ...group.map(({ label }) => right(label))],
            samples.map((i) => [
              positions[i]!,
              ...group.map(({ values, band }) =>
                band ? `${number(values[i]!)} ± ${number(band[i]!)}` : number(values[i]!),
              ),
            ]),
          ),
        ),
        marks(yUnit ?? '', figure.thresholds),
      ].join('');
    }
    case 'trace': {
      const { unit, lanes, show, thresholds, pins } = figure;
      const ends = show === 'range';
      return (
        dataTable(
          [{ label: '' }, right(`Start, ${unit}`), right(`${ends ? 'End' : 'Length'}, ${unit}`)],
          lanes.map(({ label, note, start, duration }) => [
            note ? `${label} (${note})` : label,
            amount(start, unit, language),
            amount(ends ? Number((start + duration).toPrecision(12)) : duration, unit, language),
          ]),
        ) +
        marks(unit, [
          ...(thresholds ?? []),
          ...(pins ?? []).map(({ note, at }) => ({ label: note, at })),
        ])
      );
    }
    default:
      return '';
  }
}

function chartSource(figure: Figure, cite: Cite) {
  return figure.kind === 'bars' && figure.source
    ? `<span class="chart-source"><span lang="en" xml:lang="en">Source</span> ${cite(e(figure.source))}</span>`
    : '';
}

const UNSPACED = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}]/u;
/** Turns each [@id] in escaped text into a numbered link to that source. */
type Cite = (html: string) => string;
function citations(sources: Book['sources']): Cite {
  const numbers = new Map(sources.flatMap(({ id }, i) => (id ? [[id, i + 1] as const] : [])));
  const link = (html: string) =>
    html.replace(CITATION, (mark, id: string) => {
      const number = numbers.get(id);
      invariant(
        number,
        'MISSING_SOURCE',
        `${mark} cites a source that is not listed. Add "id": "${id}" to it in sources.`,
      );
      return `<a epub:type="biblioref" role="doc-biblioref" class="citation" href="sources.xhtml#source-${id}" lang="en" xml:lang="en" aria-label="Source ${number}">[${number}]</a>`;
    });
  // Keep the mark on the same line as the word it follows. An entity is never split.
  return (html) =>
    html.replace(
      /((?:&[#\w]+;|[^\s<>&;[\]]){1,24})?((?:\[@[a-z][a-z0-9-]*\])+)/gu,
      (_, word: string | undefined, marks: string) => {
        if (!word) return link(marks);
        // Japanese and Chinese break between any two characters, so two are enough to hold on to.
        const end = UNSPACED.test(word) ? word.search(/(?:&[#\w]+;|.){1,2}$/u) : 0;
        return `${word.slice(0, end)}<span class="cited">${word.slice(end)}${link(marks)}</span>`;
      },
    );
}

/** English prose gets printed quotation marks. Code and other languages stay as written. */
const isEnglish = (language: string) => new Intl.Locale(language).language === 'en';
function curl(text: string): string {
  const opened = text.replace(/(^|[\s([{\u2013\u2014-])"(?=\S)/gu, '$1“');
  return (opened === text ? text : opened.replace(/"/g, '”')).replace(
    /(?<=[\p{L}\p{N}])'(?=\p{L})/gu,
    '’',
  );
}

async function figureAsset(figure: Figure, assets: ReadonlyMap<string, Asset>, language: string) {
  if (figure.kind !== 'image') {
    // The fonts hold é as one character, not as an e and an accent.
    const svg = renderFigureSvg(figure, language).normalize('NFC');
    const lettering = unescapeXml(svg.replace(/<[^>]*>/g, ' '));
    const missing = await undrawable(lettering);
    // A label with holes in it can say something false, so there is no picture without them.
    invariant(
      !missing.length,
      'FIGURE_CHARACTERS',
      `Figure ${figure.id} can’t draw ${missing.slice(0, 8).join(' ')}. Drawings are lettered in Latin, Greek, Cyrillic and Japanese. Use other words, or a table of words, which is set as text.`,
    );
    return {
      type: 'image/png' as const,
      bytes: await rasterize(svg),
      narrowest: narrowestWidth(svg),
      broken: brokenWords(figure, lettering),
    };
  }
  const asset = assets.get(figure.assetId);
  invariant(asset, 'MISSING_ASSET', `Image ${figure.id} is missing or not owned by this account.`);
  return { ...asset, narrowest: 0, broken: [] };
}

const SHORT_BOOK = 5000;
const CONTENTS_LINES = 10;

// The tallest a picture can be, as a share of its width, and still leave a Kindle page room for its caption.
const PAGE_SHAPE = 1.1;
// A phone page in the Kindle app, and the smallest lettering to allow on it, in pixels.
const PHONE_LINE = 340;
const SMALLEST_TYPE = 9;
// Past this, a drawing is too crowded even at the full width of the page.
const CROWDED = 160;

/** The share of the line, in per cent, below which a drawing's lettering is too small to read. */
function narrowestWidth(svg: string): number {
  const across = viewSize(svg).width;
  const sizes = Array.from(svg.matchAll(/font(?:-size)?[=:]["\s]*([\d.]+)/g), (m) => Number(m[1]));
  if (!sizes.length) return 0;
  return Math.ceil((100 * SMALLEST_TYPE * across) / (Math.min(...sizes) * PHONE_LINE));
}

/** How much of the line a picture may fill, in per cent, to share one page with its caption. */
function pageWidth(figure: Figure, bytes: Uint8Array): number {
  // A wide plate is turned on its side to fill the page.
  if ('wide' in figure && figure.wide) return 100;
  const { width, height } = imageInfo(bytes);
  return Math.min(100, Math.floor((100 * PAGE_SHAPE * width) / height));
}

// A link or picture whose address was refused, or an HTML tag.
const UNSET =
  /!?\[[^\]]+\]\([^()\s]+\)|<\/?(?:a|b|br|center|code|details|div|em|font|h[1-6]|hr|i|img|kbd|li|mark|ol|p|s|small|span|strong|sub|summary|sup|table|td|tr|u|ul)\b[^<>]*>/gi;

interface BookFigure {
  figure: Figure;
  number: number;
  filename: string;
  /** Absent when the figure is set as text. */
  asset?: Asset;
  width: number;
  table: string;
  values: string;
  previewUrl?: string;
}

function renderChapter(
  chapter: Book['chapters'][number],
  index: number,
  rendered: ReadonlyMap<string, BookFigure>,
  assignedFigureIds: Set<string>,
  chapterCount: number,
  english: boolean,
  cite: Cite,
  plain = false,
) {
  const newFigures: BookFigure[] = [];
  const warnings: string[] = [];
  const notes: { id: string; num: number; text: string }[] = [];
  const usedNotes = new Set<string>();
  const chapterNoteById = new Map((chapter.footnotes ?? []).map((fn) => [fn.id, fn.text]));

  const addNote = (text: string) => {
    const num = notes.length + 1;
    const id = `fn-c${index + 1}-${num}`;
    notes.push({ id, num, text });
    return `<a epub:type="noteref" class="noteref" id="ref-${id}" href="#${id}" lang="en" xml:lang="en" aria-label="Note ${num}">${num}</a>`;
  };

  const md = new MarkdownIt({
    html: false,
    xhtmlOut: true,
    linkify: false,
    typographer: english,
  }).disable('replacements');
  md.validateLink = (href: string) => {
    if (href.startsWith('figure:')) return true;
    try {
      const u = new URL(href);
      return /^(?:https?|mailto):$/.test(u.protocol) && !u.username && !u.password;
    } catch {
      return false;
    }
  };
  md.renderer.rules.link_open = (tokens, at, options, _env, renderer) => {
    invariant(
      !tokens[at]!.attrGet('href')?.startsWith('figure:'),
      'FIGURE_LINK',
      'Place a figure with ![description](figure:id) in its own paragraph. A text link cannot open one.',
    );
    return renderer.renderToken(tokens, at, options);
  };
  md.renderer.rules.image = (tokens, at) => {
    const token = tokens[at]!;
    const ref = token.attrGet('src') ?? '';
    const entry = rendered.get(ref.replace(/^figure:/, ''));
    invariant(
      ref.startsWith('figure:') && entry,
      'MISSING_FIGURE',
      `Use a defined figure:id reference, not a remote image: ${ref.slice(0, 100)}`,
    );
    const { figure: image, number, filename, width, table, values } = entry;
    const isFirst = !assignedFigureIds.has(image.id);
    if (isFirst) {
      assignedFigureIds.add(image.id);
      newFigures.push(entry);
    }
    const noteRef = image.footnote ? addNote(image.footnote) : '';
    return [
      `<figure${isFirst ? ` id="fig-${image.id}"` : ''} class="figure-${image.kind}"${table ? ` aria-label="${e(image.alt)}"` : ''}>`,
      (table && cite(table)) ||
        `<img src="${filename}" alt="${e(image.alt)}"${width < 100 ? ` style="width:${width}%"` : ''}/>`,
      '<figcaption>',
      `<span lang="en" xml:lang="en" dir="ltr" class="figure-number">Figure ${number}.</span> `,
      `<span class="caption-text">${cite(e(image.caption))}${noteRef}</span>`,
      chartSource(image, cite),
      isFirst && values
        ? `<a class="read-values" lang="en" xml:lang="en" href="figures.xhtml#values-${image.id}">${image.kind === 'equation' ? 'Read formula' : 'Read values'}</a>`
        : '',
      '</figcaption></figure>\n',
    ].join('');
  };
  const sections: SectionLink[] = [];
  // A skipped Markdown level belongs to the nearest preceding shallower heading.
  const parents: { level: number; children: SectionLink[] }[] = [{ level: 1, children: sections }];
  let heading = 0;
  let headingBase = 1;
  md.renderer.rules.heading_open = (tokens, at) => {
    const depth = Number(tokens[at]!.tag.slice(1)) - headingBase + 2;
    const level = Math.min(6, depth);
    tokens[at]!.tag = `h${level}`;
    const id = `chapter-${index + 1}-section-${++heading}`;
    const title = tokens[at + 1]?.children
      ?.map((token) =>
        token.type === 'text' && !linkedText.has(token)
          ? token.content
              .replace(CITATION, '')
              .replace(/\[\^([a-z0-9-]{1,24})\]/g, (match, key: string) =>
                chapterNoteById.has(key) ? '' : match,
              )
          : token.type === 'softbreak' || token.type === 'hardbreak'
            ? ' '
            : token.content,
      )
      .join('')
      .trim();
    while (parents.at(-1)!.level >= depth) parents.pop();
    if (title) {
      const children: SectionLink[] = [];
      parents.at(-1)!.children.push({ title, id, children });
      parents.push({ level: depth, children });
    }
    return `<h${level} id="${id}">`;
  };
  md.renderer.rules.heading_close = (tokens, at) =>
    `</h${Math.min(6, Number(tokens[at]!.tag.slice(1)) - headingBase + 2)}>\n`;
  const tokens = md.parse(chapter.markdown, {});
  const levels = tokens.filter((t) => t.type === 'heading_open').map((t) => Number(t.tag.slice(1)));
  headingBase = levels.length ? Math.min(...levels) : 1;
  // Repeat plain column labels only when the whole row can reflow. Never
  // hide interactive headers, or let repeated labels multiply without bound.
  let labelBudget = LIMITS.xml / 8;
  let tableStart = 0;
  const linkedText = new WeakSet();
  for (const [at, t] of tokens.entries()) {
    if (t.type === 'table_open') tableStart = at;
    if (t.type === 'th_open') t.attrSet('scope', 'col');
    if (t.type === 'table_close') {
      const table = tokens.slice(tableStart, at);
      const headers = table.flatMap((token, i) =>
        token.type === 'th_open' ? [table[i + 1]!] : [],
      );
      const cells = table.filter((token) => token.type === 'td_open');
      const labels = headers.map(
        (header) =>
          header.children
            ?.map((part) => part.content)
            .join('')
            .replace(CITATION, '')
            .trim() ?? '',
      );
      const cost =
        (labels.reduce((n, label) => n + e(label).length + 16, 0) * cells.length) / headers.length;
      if (
        headers.length >= 4 &&
        cells.length &&
        cost <= labelBudget &&
        labels.every((label) => label && !label.includes('[^')) &&
        !headers.some((header) => header.children?.some((part) => part.type === 'link_open'))
      ) {
        labelBudget -= cost;
        tokens[tableStart]!.attrSet('class', 'wide-data');
        cells.forEach((cell, i) => cell.attrSet('data-label', labels[i % labels.length]!));
      }
    }
    if (t.children) {
      let inLink = false;
      for (const child of t.children) {
        if (child.type === 'link_open') inLink = true;
        else if (child.type === 'link_close') inLink = false;
        else if (inLink) linkedText.add(child);
      }
    }
    if (t.type === 'fence' && t.content.split('\n').some((l) => l.length > 90))
      warnings.push(
        `${chapter.title}: a code line exceeds 90 characters; check small-screen wrapping.`,
      );
    if (t.type === 'inline' && t.children?.some((c) => c.type === 'image')) {
      invariant(
        tokens[at - 1]?.type === 'paragraph_open' &&
          tokens[at + 1]?.type === 'paragraph_close' &&
          t.children.every(
            (c) =>
              ['image', 'softbreak', 'hardbreak'].includes(c.type) ||
              (c.type === 'text' && !c.content.trim()),
          ),
        'FIGURE_PLACEMENT',
        `${chapter.title}: put figure references in their own paragraph, separated from prose by a blank line.`,
      );
      tokens[at - 1]!.hidden = true;
      tokens[at + 1]!.hidden = true;
    }
  }
  // Number prose and figure notes in reading order. Literal code and link
  // attributes must never acquire note markup.
  const renderText = md.renderer.rules.text!;
  md.renderer.rules.text = (tokens, at, options, env, self) => {
    const text = renderText(tokens, at, options, env, self);
    if (linkedText.has(tokens[at]!)) return text;
    return cite(text).replace(/\[\^([a-z0-9-]{1,24})\]/g, (match, key: string) => {
      const note = chapterNoteById.get(key);
      if (note) usedNotes.add(key);
      return note ? addNote(note) : match;
    });
  };
  const body = md.renderer.render(tokens, md.options, {});
  // Code may show a mark on purpose.
  const prose = body.replace(/<(code|pre)\b[\s\S]*?<\/\1>/g, '');
  const defined = new Set(
    Array.from(chapter.markdown.matchAll(/^\[\^([a-z0-9-]{1,24})\]:/gm), ([, id]) => `[^${id}]`),
  );
  for (const mark of defined)
    warnings.push(
      `${chapter.title}: ${mark}: is not a note here. Put its text in the chapter’s footnotes.`,
    );
  for (const mark of new Set(prose.match(/\[\^[a-z0-9-]{1,24}\]/g)))
    if (!defined.has(mark))
      warnings.push(`${chapter.title}: ${mark} has no footnote, so it prints as it is.`);
  // Other Markdown a chat might use, which a book has no way to set.
  const raw = new Set<string>();
  for (const { type, children } of tokens) {
    if (type !== 'inline') continue;
    const words = (children ?? [])
      .map((part) => (part.type === 'text' ? part.content : ' '))
      .join('');
    for (const [found] of words.matchAll(UNSET)) raw.add(found.slice(0, 60));
    if (children?.some((part) => linkedText.has(part) && part.content.search(CITATION) >= 0))
      warnings.push(
        `${chapter.title}: a [@id] inside a link prints as it is. Put it after the link.`,
      );
  }
  if (raw.size)
    warnings.push(
      `${chapter.title}: ${Array.from(raw).slice(0, 4).join(', ')} will print as it is. Links need a full web address, pictures need a figure, and HTML is not used.`,
    );
  for (const id of chapterNoteById.keys())
    if (!usedNotes.has(id))
      warnings.push(
        `${chapter.title}: footnote ${id} is never marked with [^${id}], so it is left out.`,
      );
  const footnotesHtml = notes.length
    ? `<div class="footnotes">${notes
        .map(
          (note) =>
            `<aside epub:type="footnote" id="${note.id}" class="footnote"><p><a class="note-return" href="#ref-${note.id}" lang="en" xml:lang="en" aria-label="Back to reference ${note.num}">${note.num}.</a> ${cite(e(note.text))}</p></aside>`,
        )
        .join('')}</div>`
    : '';
  return {
    html: [
      `<section epub:type="chapter" class="chapter" id="chapter-${index + 1}">`,
      '<header class="chapter-heading">',
      plain ? '' : `<img class="opener" src="opener-${index + 1}.png" alt=""/>`,
      `<p lang="en" xml:lang="en" dir="ltr" class="chapter-number">Chapter ${index + 1}${chapterCount > 1 ? ` of ${chapterCount}` : ''}</p>`,
      `<h1>${e(chapter.title)}</h1>`,
      '</header>',
      body,
      footnotesHtml,
      '</section>',
    ].join(''),
    sections,
    newFigures,
    warnings,
  };
}

interface Illustration {
  id: string;
  number: number;
  chapter: number;
  caption: string;
}

function illustrationLabel(item: Illustration, chapters: number) {
  return `Figure ${item.number}${chapters > 1 ? ` · Chapter ${item.chapter}` : ''}`;
}

function editionSummary(book: Book) {
  const count = (n: number, label: string) => (n ? `${n} ${label}${n === 1 ? '' : 's'}` : '');
  return [
    count(book.chapters.length, 'chapter'),
    count(book.figures.length, 'figure'),
    count(book.sources.length, 'source'),
  ]
    .filter(Boolean)
    .join(' · ');
}

function readingPreview(
  book: Book,
  body: string,
  rtl: boolean,
  cover: Uint8Array,
  toc: ContentsEntry[],
  illustrations: Illustration[],
): string {
  const byline = [book.creator, book.edition].filter(Boolean).join(' · ');
  const contents = toc
    .filter((entry) => entry.href !== 'title.xhtml')
    .map(({ href, title, sections }) => {
      const lang = href === 'sources.xhtml' ? ' lang="en"' : '';
      return `<li><a${lang} href="#${href.slice(0, -6)}">${e(title)}</a>${sectionList(sections, '')}</li>`;
    });
  const figures = illustrations.map(
    (figure) =>
      `<li><a id="illustration-${figure.number}" href="#fig-${figure.id}"><span lang="en" dir="ltr">${illustrationLabel(figure, book.chapters.length)}</span><span lang="${e(book.language)}">${e(figure.caption)}</span></a></li>`,
  );
  const showContents =
    contents.length > 1 ||
    figures.length > 0 ||
    toc.some(({ sections }) => sections && (sections.length > 1 || sections[0]?.children.length));
  return [
    '<!doctype html>',
    `<html lang="${e(book.language)}"${rtl ? ' dir="rtl"' : ''}>`,
    '<head><meta charset="utf-8"/>',
    '<meta name="viewport" content="width=device-width,initial-scale=1"/>',
    `<title>${e(book.title)}</title>`,
    `<style>${PREVIEW_CSS}</style>`,
    '</head><body>',
    '<a lang="en" class="preview-skip" href="#reading-text">Skip to book text</a>',
    `<section lang="en" class="preview-tools" aria-label="Reading controls"><a href="/app#files-panel"><svg aria-hidden="true" viewBox="0 0 20 22" width="18" height="20">${palimMark(0, 0, 1, { front: 'currentColor', back: 'currentColor' })}</svg><span class="reader-name" aria-hidden="true">Palim</span>Open Shelf</a>`,
    '<div class="reading-options" dir="ltr">',
    '<div role="radiogroup" aria-label="Text size">',
    '<label title="Smaller text"><input type="radio" name="size" value="small" aria-label="Smaller text"/><span>A</span></label>',
    '<label title="Standard text"><input type="radio" name="size" value="standard" aria-label="Standard text" checked/><span>A</span></label>',
    '<label title="Larger text"><input type="radio" name="size" value="large" aria-label="Larger text"/><span>A</span></label>',
    '</div>',
    '<label title="Use a sans-serif typeface"><input type="checkbox" id="sans" aria-label="Use a sans-serif typeface"/><span>Sans</span></label>',
    '</div></section>',
    '<header class="preview-header">',
    // Kept small beside the title: the first paragraph must still start in the first view.
    // The title is the page heading, so the image carries no separate name.
    `<img class="preview-cover" src="${dataUrl('image/png', cover)}" alt="" width="1200" height="1600"/>`,
    '<div class="preview-heading">',
    `<h1 id="top" tabindex="-1">${e(book.title)}</h1>`,
    book.subtitle ? `<p class="subtitle">${e(book.subtitle)}</p>` : '',
    byline ? `<p class="preview-meta">${e(byline)}</p>` : '',
    '</div></header>',
    showContents
      ? `<nav lang="en" class="preview-contents" aria-label="Contents"><details><summary id="contents">Contents<span class="edition-summary" dir="ltr">${editionSummary(book)}</span></summary><div class="preview-index"><ol lang="${e(book.language)}">${contents.join('')}</ol>${figures.length ? `<ul aria-label="Figures">${figures.join('')}</ul>` : ''}</div></details></nav>`
      : '',
    `<main id="reading-text" tabindex="-1">${body}</main>`,
    showContents
      ? '<footer lang="en" class="preview-tools"><a href="#contents">Back to contents</a></footer>'
      : '<footer lang="en" class="preview-tools"><a href="#top">Back to top</a></footer>',
    '</body></html>',
  ].join('');
}

// Validation lives here, once per manuscript; building below trusts the parsed shape.
export function parseManuscript(value: unknown): Book {
  const parsed = BookSchema.safeParse(value);
  if (!parsed.success) {
    // The caller can only repair what it can locate. Schema paths are structure,
    // not content, so they are safe to return; the messages are the schema's own
    // plain-language repair guidance. Bounded to the first few issues so the
    // payload stays small no matter how large the manuscript.
    const repairs = parsed.error.issues.slice(0, 3).map((issue) => {
      const where = issue.path.length ? `${issue.path.join('.')}: ` : '';
      return `${where}${issue.message}`.slice(0, 220);
    });
    throw new PalimError(
      'INVALID_MANUSCRIPT',
      `The manuscript could not be rendered. ${repairs.join(' ')}`.slice(0, 700),
    );
  }
  return parsed.data;
}

export async function buildBook(
  value: unknown,
  assets: ReadonlyMap<string, Asset> = new Map(),
  now = new Date(),
  build?: string,
): Promise<BuiltBook> {
  return buildParsedBook(parseManuscript(value), assets, now, build);
}

export async function buildParsedBook(
  book: Book,
  assets: ReadonlyMap<string, Asset> = new Map(),
  now = new Date(),
  build?: string,
): Promise<BuiltBook> {
  const script = new Intl.Locale(book.language).maximize().script;
  const rtl = ['Adlm', 'Arab', 'Hebr', 'Mand', 'Nkoo', 'Rohg', 'Samr', 'Syrc', 'Thaa'].includes(
    script ?? '',
  );
  // The identifier hashes the bare canonical manuscript, so reproduction is
  // input-and-clock deterministic. The stored sidecar wraps that manuscript in
  // its provenance: the effective rendering time and the build that rendered
  // it (null when the deployment did not say), which is what a later reader
  // needs to explain a changed or unchanged output.
  const manuscriptJson = JSON.stringify(book, null, 2),
    identifier = `urn:sha256:${await sha256(manuscriptJson)}`;
  const modified = now.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const source = JSON.stringify(
    {
      renderedAt: modified,
      build: build ?? null,
      manuscript: book,
    },
    null,
    2,
  );
  // The cover and the package keep the title exactly as given. The pages are typeset.
  const english = isEnglish(book.language);
  const { title: coverTitle, subtitle: coverSubtitle } = book;
  if (english)
    book = {
      ...book,
      title: curl(book.title),
      subtitle: book.subtitle && curl(book.subtitle),
      description: book.description && curl(book.description),
      chapters: book.chapters.map((chapter) => ({
        ...chapter,
        title: curl(chapter.title),
        footnotes: chapter.footnotes?.map((note) => ({ ...note, text: curl(note.text) })),
      })),
      figures: book.figures.map((figure) => ({
        ...figure,
        caption: curl(figure.caption),
        footnote: figure.footnote && curl(figure.footnote),
      })),
      sources: book.sources.map((entry) => ({ ...entry, note: entry.note && curl(entry.note) })),
    };
  const notes = editorNotes(book);
  const zip = new JSZip();
  const file = (path: string, data: string | Uint8Array, store = false) =>
    zip.file(path, data, {
      date: new Date('2000-01-01T00:00:00Z'),
      createFolders: false,
      compression: store ? 'STORE' : 'DEFLATE',
    });
  file('mimetype', 'application/epub+zip', true);
  file(
    'META-INF/container.xml',
    '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
  );
  file('EPUB/style.css', BOOK_CSS);
  const manifest = [
    { id: 'css', href: 'style.css', type: 'text/css', properties: '' },
    { id: 'nav', href: 'nav.xhtml', type: 'application/xhtml+xml', properties: 'nav' },
    { id: 'cover-image', href: 'cover.png', type: 'image/png', properties: 'cover-image' },
  ];
  const undrawn = await undrawable(
    [coverTitle, coverSubtitle, book.creator].join(' ').normalize('NFC'),
  );
  const cover = await rasterize(
    coverSvg(
      coverTitle,
      coverSubtitle,
      book.creator,
      book.plain ? 'plain' : book.drawing,
      new Set(undrawn),
    ),
  );
  file('EPUB/cover.png', cover, true);
  const warnings: string[] = [];
  const cite = citations(book.sources);
  const rendered = new Map<string, BookFigure>();
  // Render sequentially to bound WASM image memory across a manuscript's figures.
  for (const [index, figure] of book.figures.entries()) {
    const table = textTable(figure);
    const asset = table ? undefined : await figureAsset(figure, assets, book.language);
    const id = `fig-${figure.id}`;
    const filename = `${id}.${asset?.type === 'image/jpeg' ? 'jpg' : 'png'}`;
    if (asset) {
      file(`EPUB/${filename}`, asset.bytes, true);
      manifest.push({ id, href: filename, type: asset.type, properties: '' });
    }
    const width = asset ? pageWidth(figure, asset.bytes) : 100;
    if (asset?.broken.length)
      warnings.push(
        `Figure ${figure.id} splits ${asset.broken
          .slice(0, 4)
          .map((word) => `“${word}”`)
          .join(', ')} in the middle, because there is no room. Shorten it or give it more space.`,
      );
    const narrowest = Math.min(100, asset?.narrowest ?? 0);
    if (asset && asset.narrowest > CROWDED && !('wide' in figure && figure.wide))
      warnings.push(
        `Figure ${figure.id} is so crowded that its lettering will be tiny on a Kindle. Use fewer parts or shorter words, or make it two figures.`,
      );
    else if (width < narrowest)
      warnings.push(
        `Figure ${figure.id} is too tall to share a page with its caption. Use fewer steps from top to bottom, or make it two figures.`,
      );
    // Numbers the chapter already spells out are not repeated at the back.
    const home = book.chapters.find(({ markdown }) => markdown.includes(`(figure:${figure.id})`));
    const told = table || (home && saidInProse(figure, home.markdown));
    rendered.set(figure.id, {
      figure,
      number: index + 1,
      filename,
      asset,
      width: Math.max(width, narrowest),
      table,
      values: told ? '' : cite(figureValues(figure, book.language)),
    });
  }
  const turns = openerTurns(book.chapters.map((chapter) => chapter.title));
  for (const [index, chapter] of book.plain ? [] : book.chapters.entries()) {
    const href = `opener-${index + 1}.png`;
    // Solid black joins a dark page. Kindle fills a transparent picture with white.
    const art = `<svg xmlns="http://www.w3.org/2000/svg" width="${OPENER.width}" height="${OPENER.height}"><path d="${openerArt(chapter.title, turns[index])}" fill="${PALIM_PALETTE.coverInk}" shape-rendering="crispEdges"/></svg>`;
    file(`EPUB/${href}`, await rasterize(art, PALIM_PALETTE.cover), true);
    manifest.push({ id: `opener-${index + 1}`, href, type: 'image/png', properties: '' });
  }
  const spine: string[] = [],
    toc: ContentsEntry[] = [],
    loi: Illustration[] = [],
    details: string[] = [],
    preview: string[] = [];
  if (undrawn.length)
    warnings.push(
      'The cover cannot draw some characters in the title, subtitle or author, so those are missing from the cover image. The text inside the book is unaffected.',
    );
  const writePage = (id: string, title: string, body: string) => {
    const href = `${id}.xhtml`;
    const xml = xhtml(title, book.language, body, rtl);
    invariant(
      xml.length <= LIMITS.xml,
      'PAGE_TOO_LARGE',
      `“${title}” is too long to set as one page. Split it, or shorten its tables.`,
    );
    parseXml(xml);
    file(`EPUB/${href}`, xml);
    manifest.push({ id, href, type: 'application/xhtml+xml', properties: '' });
    return href;
  };
  const addPage = (id: string, title: string, body: string, sections?: SectionLink[]) => {
    const nextIndex = id.startsWith('chapter-') ? Number(id.slice(8)) : 0;
    const next = nextIndex ? book.chapters[nextIndex] : undefined;
    const nextLink = () => {
      const target = next
        ? `chapter-${nextIndex + 1}`
        : nextIndex && book.sources.length
          ? 'sources'
          : '';
      return target
        ? `<a class="turn" rel="next" href="#${target}"><span lang="en">${next ? 'Next chapter' : 'Finally'}</span> <strong${next ? '' : ' lang="en"'}>${next ? e(next.title) : 'Sources'}</strong></a>`
        : '';
    };
    const href = writePage(id, title, body);
    spine.push(id);
    toc.push({ title, href, sections });
    if (id === 'title') return;
    const previewBody = body
      .replace(/(<img src="fig-[^>]*?) style="width:\d+%"/g, '$1')
      .replace(
        /<img class="opener"[^>]*>/,
        () =>
          `<svg class="opener" aria-hidden="true" viewBox="0 0 ${OPENER.width} ${OPENER.height}"><path d="${openerArt(title, turns[nextIndex - 1])}"/></svg>`,
      )
      .replace(/<\/section>$/, () => nextLink() + '</section>')
      .replace('<section ', () => `<section tabindex="-1" aria-label="${e(title)}" `)
      .replaceAll('<aside id=', '<aside tabindex="-1" id=')
      .replace(
        /<a class="read-values" [^>]*href="figures\.xhtml#values-([a-z0-9-]+)">([^<]+)<\/a>/g,
        (_, figureId: string, action: string) =>
          `<details class="values"><summary lang="en">${action}</summary>${rendered.get(figureId)!.values}</details>`,
      )
      .replace(/ epub:type="(?:chapter|bibliography|biblioref|noteref|footnote)"/g, '')
      .replace(
        /<span [^>]*class="figure-number">Figure (\d+)\.<\/span>/g,
        '<a lang="en" dir="ltr" href="#illustration-$1" aria-label="Figure $1 in the list of figures" class="figure-number">Figure $1.</a>',
      )
      .replaceAll('href="sources.xhtml#', 'href="#')
      .replace(/<figure id=/g, '<figure tabindex="-1" id=')
      .replace(
        /(<img src="fig-[^"]+" alt="[^"]*"\/>)<figcaption>(<a [^>]*class="figure-number">Figure (\d+)\.<\/a>) /g,
        '<div class="figure-tools" lang="en">$2<label><input type="checkbox" aria-label="Enlarge figure $3"/><span>Enlarge</span></label></div><div class="figure-view" tabindex="0" role="group" aria-label="Figure $3">$1</div><figcaption>',
      )
      .replace(/<table(?: class="wide-data")?>([\s\S]*?)<\/thead>/g, (header: string) => {
        const wide = (header.match(/<th[ >]/g) || []).length >= 5;
        return `<div class="preview-table"${wide ? ' tabindex="0"' : ''}>${header}`;
      })
      .replaceAll('</table>', '</table></div>');
    if (id === 'chapter-1' && book.chapters.length === 1 && title === book.title) {
      preview.push(previewBody.replace(/<header class="chapter-heading">[\s\S]*?<\/header>/, ''));
    } else
      preview.push(
        previewBody.replace(
          /<(\/?)h([1-5])(\s[^>]*)?>/g,
          (_, close: string, level: string, attrs: string = '') =>
            `<${close}h${Number(level) + 1}${attrs}>`,
        ),
      );
  };
  // Kindle consumes the OPF cover image; a duplicate HTML cover in the spine can fail conversion.
  addPage(
    'title',
    book.title,
    [
      '<section epub:type="titlepage" class="title-page">',
      book.edition ? `<p class="imprint">${e(book.edition)}</p>` : '',
      `<h1 id="top" tabindex="-1">${e(book.title)}</h1>`,
      book.subtitle ? `<p class="subtitle">${e(book.subtitle)}</p>` : '',
      book.creator ? `<p class="author">${e(book.creator)}</p>` : '',
      book.description ? `<p class="description">${e(book.description)}</p>` : '',
      book.sourceRevision
        ? `<p class="source-note" lang="en" xml:lang="en">Source revision: ${e(book.sourceRevision)}</p>`
        : '',
      '</section>',
    ].join(''),
  );
  const assignedFigureIds = new Set<string>();
  for (const [index, chapter] of book.chapters.entries()) {
    const chapterPage = renderChapter(
      chapter,
      index,
      rendered,
      assignedFigureIds,
      book.chapters.length,
      english,
      cite,
      book.plain,
    );
    addPage(`chapter-${index + 1}`, chapter.title, chapterPage.html, chapterPage.sections);
    for (const { figure: fig, number, values: valueBody } of chapterPage.newFigures) {
      if (valueBody)
        details.push(
          `<section class="values" id="values-${fig.id}"><h2 lang="en" xml:lang="en">Figure ${number}</h2><p class="value-caption">${cite(e(fig.caption))}</p>${valueBody}${chartSource(fig, cite)}<p class="return"><a lang="en" xml:lang="en" href="chapter-${index + 1}.xhtml#fig-${fig.id}">Back to figure ${number}</a></p></section>`,
        );
      loi.push({
        id: fig.id,
        caption: fig.caption,
        number,
        chapter: index + 1,
      });
    }
    warnings.push(...chapterPage.warnings);
  }

  for (const figure of book.figures)
    invariant(
      assignedFigureIds.has(figure.id),
      'UNUSED_FIGURE',
      `Figure ${figure.id} is not referenced; insert ![description](figure:${figure.id}) in a chapter.`,
    );
  if (book.sources.length) {
    const sourcesPage = [
      '<section epub:type="bibliography" class="source-section" id="sources" lang="en">',
      `<h1 dir="ltr">Sources and further reading</h1><ol lang="${e(book.language)}">`,
      ...book.sources.map(
        (entry) =>
          `<li${entry.id ? ` id="source-${entry.id}"` : ''}><p><a href="${e(entry.url)}">${e(entry.title)}</a> <span class="source-host" dir="ltr">${e(new URL(entry.url).host.replace(/^www\./, ''))}</span></p>${entry.note ? `<p>${e(entry.note)}</p>` : ''}</li>`,
      ),
      '</ol></section>',
    ].join('');
    addPage('sources', 'Sources and further reading', sourcesPage);
  }
  const wordCount = book.chapters.reduce((n, { markdown }) => n + count(markdown), 0);
  // A short book's contents fit one page. Its sections stay in the reader's own menu.
  const countSections = (list: SectionLink[] = []): number =>
    list.reduce((n, section) => n + 1 + countSections(section.children), 0);
  const lines = toc
    .slice(1)
    .reduce((n, { sections }) => n + 1 + countSections(sections), details.length ? 1 : 0);
  const brief = wordCount < SHORT_BOOK && lines > CONTENTS_LINES;
  // The title page is the page before, so it is not listed.
  const entries = toc.slice(1).map(({ href, title, sections }) => {
    const lang = href === 'sources.xhtml' ? ' lang="en" xml:lang="en"' : '';
    return `<li${lang ? ' class="front-back"' : ''}><a href="${href}"${lang}>${e(title)}</a>${sectionList(sections, href, brief)}</li>`;
  });
  if (details.length) {
    writePage(
      'figures',
      'Figures in words',
      `<section class="figure-words"><h1 lang="en" xml:lang="en">Figures in words</h1>${details.join('')}</section>`,
    );
    entries.push(
      '<li class="front-back"><a href="figures.xhtml" lang="en" xml:lang="en">Figures in words</a></li>',
    );
  }
  // Kindle ignores linear="no" and would show these pages last, so everything has a real place:
  // contents before the first chapter, figures in words at the back. One short chapter needs neither.
  const showContents = entries.length > 1 || Boolean(toc[1]?.sections?.length);
  file(
    'EPUB/nav.xhtml',
    xhtml(
      'Contents',
      'en',
      `<section id="toc"><h1>Contents</h1><nav epub:type="toc" title="Contents"><ol lang="${e(book.language)}" xml:lang="${e(book.language)}">${entries.join('')}</ol></nav></section>` +
        '<nav epub:type="landmarks" hidden="hidden"><h2>Book navigation</h2><ol>' +
        '<li><a epub:type="titlepage" href="title.xhtml">Title page</a></li>' +
        (showContents ? '<li><a epub:type="toc" href="nav.xhtml#toc">Contents</a></li>' : '') +
        '<li><a epub:type="bodymatter" href="chapter-1.xhtml">Start reading</a></li>' +
        (book.sources.length
          ? '<li><a epub:type="bibliography" href="sources.xhtml">Sources and further reading</a></li>'
          : '') +
        '</ol></nav>',
      rtl,
    ),
  );
  file(
    'EPUB/package.opf',
    [
      '<?xml version="1.0" encoding="utf-8"?>',
      '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id">',
      '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">',
      `<dc:identifier id="book-id">${identifier}</dc:identifier>`,
      `<dc:title>${e(coverTitle)}</dc:title>`,
      `<dc:language>${e(book.language)}</dc:language>`,
      // Kindle files a book with no author under “Unknown”.
      `<dc:creator>${e(book.creator?.trim() || 'Palim')}</dc:creator>`,
      book.description ? `<dc:description>${e(book.description)}</dc:description>` : '',
      `<meta property="dcterms:modified">${modified}</meta>`,
      '<meta property="rendition:layout">reflowable</meta>',
      '</metadata><manifest>',
      ...manifest.map(
        (item) =>
          `<item id="${item.id}" href="${item.href}" media-type="${item.type}"${item.properties ? ` properties="${item.properties}"` : ''}/>`,
      ),
      rtl ? '</manifest><spine page-progression-direction="rtl">' : '</manifest><spine>',
      ...[
        spine[0]!,
        ...(showContents ? ['nav'] : []),
        ...spine.slice(1),
        ...(details.length ? ['figures'] : []),
      ].map((id) => `<itemref idref="${id}"/>`),
      '</spine></package>',
    ].join(''),
  );
  const bytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
    platform: 'DOS',
  });
  invariant(
    bytes.length <= LIMITS.output,
    'BOOK_TOO_LARGE',
    'The generated EPUB exceeds 10 MiB. Reduce images or split the guide.',
  );
  if (!canEmail(bytes.length))
    warnings.push('The book is downloadable but exceeds the Cloudflare email budget.');
  let inlined = 0;
  const inlinePreview = preview
    .join('\n')
    .replace(/src="fig-([a-z0-9-]+)\.(?:png|jpg)"/g, (_, id: string) => {
      const entry = rendered.get(id)!;
      entry.previewUrl ??= dataUrl(entry.asset!.type, entry.asset!.bytes);
      inlined += entry.previewUrl.length;
      invariant(
        inlined <= LIMITS.preview,
        'PREVIEW_TOO_LARGE',
        'The same large image appears too many times. Use it once, or supply a smaller file.',
      );
      return `src="${entry.previewUrl}"`;
    });
  return {
    bytes,
    source,
    preview: readingPreview(book, inlinePreview, rtl, cover, toc, loi),
    cover,
    filename: safeFilename(book.title, 'application/epub+zip'),
    hash: await sha256(bytes),
    wordCount,
    warnings,
    notes,
    drawings: Array.from(rendered.values()).flatMap(({ figure, asset }) =>
      asset && figure.kind !== 'image' ? [{ id: figure.id, bytes: asset.bytes }] : [],
    ),
  };
}
