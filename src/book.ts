import { OPENER, openerArt } from '../public/cover-art.js';
import JSZip from 'jszip';
import MarkdownIt from 'markdown-it';
import { BookSchema, LIMITS, type Book, type Figure } from './schema.js';
import { escapeXml as e, xhtml, parseXml } from './xml.js';
import { sha256 } from './bytes.js';
import {
  renderFigureSvg,
  equationParts,
  coverSvg,
  palimMark,
  coverCanDraw,
  type Asset,
} from './figures.js';
import { invariant, PalimError } from './errors.js';
import { canEmail, safeFilename } from './mail.js';
import { rasterize } from './raster.js';
import { BOOK_CSS, PREVIEW_CSS, PALIM_PALETTE } from './book-styles.js';

function dataUrl(type: string, bytes: Uint8Array): string {
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += 8192)
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
  return `data:${type};base64,${btoa(chunks.join(''))}`;
}

interface BuiltBook {
  bytes: Uint8Array;
  source: string;
  preview: string;
  cover: Uint8Array;
  filename: string;
  hash: string;
  wordCount: number;
  warnings: string[];
}

type SectionLink = { title: string; id: string; children: SectionLink[] };
type ContentsEntry = { title: string; href: string; sections?: SectionLink[] };

function sectionList(sections: SectionLink[] | undefined, href: string): string {
  if (!sections?.length) return '';
  return `<ol class="sections">${sections.map((section) => `<li><a href="${href}#${section.id}">${e(section.title)}</a>${sectionList(section.children, href)}</li>`).join('')}</ol>`;
}

// Keep the source numbers available at the reader's own text size. These
// come from the manuscript, never from rounded chart labels or image pixels.
function figureValues(figure: Figure) {
  const pair = (name: string, value: string, numeric = true, proportion?: number) =>
    `<div><dt>${e(name)}</dt><dd>${numeric ? `<span dir="ltr">${e(value)}</span>` : e(value)}${proportion === undefined ? '' : `<span class="measure" aria-hidden="true"><span style="width:${(100 * proportion).toFixed(4)}%"></span></span>`}</dd></div>`;
  const group = (title: string, rows: string) =>
    `<div class="value-group">${title ? `<p>${e(title)}</p>` : ''}<dl>${rows}</dl></div>`;
  switch (figure.kind) {
    case 'bars': {
      const max = Math.max(...figure.data.map((point) => point.value)) || 1;
      return group(
        figure.unit,
        figure.data
          .map((point) => pair(point.label, String(point.value), true, point.value / max))
          .join(''),
      );
    }
    case 'table':
      return figure.rows
        .map((row, i) =>
          group(
            String(i + 1).padStart(2, '0'),
            row.cells
              .map((cell, j) => {
                const value =
                  typeof cell === 'string'
                    ? cell
                    : 'score' in cell
                      ? `${cell.score} / ${cell.max}`
                      : cell.sparkline.join(' · ');
                return pair(figure.columns[j]!.label, value, typeof cell !== 'string');
              })
              .join(''),
          ),
        )
        .join('');
    case 'equation': {
      const { left, fraction, right, grouped } = equationParts(figure);
      const formula = fraction
        ? `${e(left)} ${grouped ? '(' : ''}<span class="fraction"><span>${e(fraction.numerator)}</span><span class="divide"> / </span><span>${e(fraction.denominator)}</span></span>${grouped ? ')' : ''} ${e(right)}`
        : e(left);
      const terms = figure.terms?.map((term) => `<li>${e(term.label)}</li>`).join('');
      return (
        `<p class="formula" dir="ltr">${formula}</p>` +
        (terms ? `<ul class="formula-terms">${terms}</ul>` : '')
      );
    }
    case 'plot':
      // Axis markers can be independent of sample positions.
      return (
        (figure.yUnit ? `<p>${e(figure.yUnit)}</p>` : '') +
        figure.series
          .map((series) =>
            group(
              series.label,
              series.values
                .map((value, i) =>
                  pair(
                    figure.xLabels?.length === series.values.length
                      ? figure.xLabels[i]!
                      : String(i + 1),
                    series.band ? `${value} ± ${series.band[i]}` : String(value),
                  ),
                )
                .join(''),
            ),
          )
          .join('') +
        (figure.thresholds?.length
          ? group('Thresholds', figure.thresholds.map((t) => pair(t.label, String(t.at))).join(''))
          : '')
      );
    case 'trace': {
      const time = (value: number) => `${value} ${figure.unit}`;
      return (
        (figure.total !== undefined ? group('', pair('Total', time(figure.total))) : '') +
        figure.lanes
          .map((lane) =>
            group(
              lane.label,
              pair('Start', time(lane.start)) +
                pair('Duration', time(lane.duration)) +
                (lane.note ? pair('Note', lane.note, false) : ''),
            ),
          )
          .join('') +
        (figure.thresholds?.length
          ? group('Thresholds', figure.thresholds.map((t) => pair(t.label, time(t.at))).join(''))
          : '') +
        (figure.pins?.length
          ? group(
              'Notes',
              figure.pins.map((p, i) => pair(`${i + 1} · ${time(p.at)}`, p.note, false)).join(''),
            )
          : '')
      );
    }
    case 'graph': {
      const nodes = new Map(figure.nodes.map((node) => [node.id, node.label]));
      return figure.nodes
        .map((node) => {
          const edges = figure.edges.filter((edge) => edge.from === node.id);
          const notes = (figure.pins ?? [])
            .map((pin, i) => (pin.at === node.id ? pair(`Note ${i + 1}`, pin.note, false) : ''))
            .join('');
          return group(
            node.label,
            edges
              .map((edge) =>
                pair(
                  [edge.label ?? 'To', edge.style === 'dashed' ? 'Dashed line' : '']
                    .filter(Boolean)
                    .join(' · '),
                  nodes.get(edge.to)!,
                  false,
                ),
              )
              .join('') +
              (edges.length ? '' : pair('Outgoing connections', '0')) +
              notes,
          );
        })
        .join('');
    }
    case 'anatomy':
      return (
        (figure.unit ? `<p>${e(figure.unit)}</p>` : '') +
        (figure.scale
          ? group(
              'Scale',
              figure.scale.map((label, i) => pair(String(i + 1), label, false)).join(''),
            )
          : '') +
        figure.rows
          .map((row, i) =>
            group(
              row.offset ?? `Row ${i + 1}`,
              row.fields.map((field) => pair(field.label, `Span · ${field.span}`)).join(''),
            ),
          )
          .join('') +
        (figure.pins?.length
          ? group(
              'Notes',
              figure.pins.map((pin, i) => pair(`${i + 1} · ${pin.at}`, pin.note, false)).join(''),
            )
          : '')
      );
    default:
      return '';
  }
}

function chartSource(figure: Figure) {
  return figure.kind === 'bars' && figure.source
    ? `<span class="chart-source"><span lang="en" xml:lang="en">Source</span> ${e(figure.source)}</span>`
    : '';
}

async function figureAsset(figure: Figure, assets: ReadonlyMap<string, Asset>): Promise<Asset> {
  if (figure.kind !== 'image')
    return { type: 'image/png', bytes: await rasterize(renderFigureSvg(figure)) };
  const asset = assets.get(figure.assetId);
  invariant(asset, 'MISSING_ASSET', `Image ${figure.id} is missing or not owned by this account.`);
  return asset;
}

interface BookFigure {
  figure: Figure;
  number: number;
  filename: string;
  asset: Asset;
  values: string;
  previewUrl?: string;
}

function renderChapter(
  chapter: Book['chapters'][number],
  index: number,
  rendered: ReadonlyMap<string, BookFigure>,
  assignedFigureIds: Set<string>,
  chapterCount: number,
  plain = false,
) {
  const newFigures: BookFigure[] = [];
  const warnings: string[] = [];
  const notes: { id: string; num: number; text: string }[] = [];
  const chapterNoteById = new Map((chapter.footnotes ?? []).map((fn) => [fn.id, fn.text]));

  const addNote = (text: string) => {
    const num = notes.length + 1;
    const id = `fn-c${index + 1}-${num}`;
    notes.push({ id, num, text });
    return `<a epub:type="noteref" class="noteref" id="ref-${id}" href="#${id}" lang="en" xml:lang="en" aria-label="Note ${num}">${num}</a>`;
  };

  const md = new MarkdownIt({ html: false, xhtmlOut: true, linkify: false, typographer: false });
  md.validateLink = (href: string) => {
    if (href.startsWith('figure:')) return true;
    try {
      const u = new URL(href);
      return u.protocol === 'https:' && !u.username && !u.password;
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
    const { figure: image, number, filename, values } = entry;
    const isFirst = !assignedFigureIds.has(image.id);
    if (isFirst) {
      assignedFigureIds.add(image.id);
      newFigures.push(entry);
    }
    const noteRef = image.footnote ? addNote(image.footnote) : '';
    return [
      `<figure${isFirst ? ` id="fig-${image.id}"` : ''} class="figure-${image.kind}">`,
      `<img src="${filename}" alt="${e(image.alt)}"/>`,
      '<figcaption>',
      `<a lang="en" xml:lang="en" dir="ltr" href="nav.xhtml#illustration-${number}" aria-label="Figure ${number} in the list of figures" class="figure-number">Figure ${number}.</a> `,
      `<span class="caption-text">${e(image.caption)}${noteRef}</span>`,
      chartSource(image),
      isFirst && values
        ? `<a class="read-values" lang="en" xml:lang="en" href="values-${image.id}.xhtml">${image.kind === 'equation' ? 'Read formula' : image.kind === 'graph' ? 'Read connections' : image.kind === 'anatomy' ? 'Read fields' : 'Read values'}</a>`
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
          ? token.content.replace(/\[\^([a-z0-9-]{1,24})\]/g, (match, key: string) =>
              chapterNoteById.has(key) ? '' : match,
            )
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
    if (chapterNoteById.size && t.children) {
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
  if (chapterNoteById.size) {
    const renderText = md.renderer.rules.text!;
    md.renderer.rules.text = (tokens, at, options, env, self) => {
      const text = renderText(tokens, at, options, env, self);
      if (!text.includes('[^') || linkedText.has(tokens[at]!)) return text;
      return text.replace(/\[\^([a-z0-9-]{1,24})\]/g, (match, key: string) => {
        const note = chapterNoteById.get(key);
        return note ? addNote(note) : match;
      });
    };
  }
  const body = md.renderer.render(tokens, md.options, {});
  const footnotesHtml = notes.length
    ? `<div class="footnotes">${notes
        .map(
          (note) =>
            `<aside epub:type="footnote" id="${note.id}" class="footnote"><p><a class="note-return" href="#ref-${note.id}" lang="en" xml:lang="en" aria-label="Back to reference ${note.num}">${note.num}.</a> ${e(note.text)}</p></aside>`,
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
  filename: string;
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
    `<div lang="en" class="preview-tools"><a href="/app#files-panel"><svg aria-hidden="true" viewBox="0 0 20 22" width="18" height="20">${palimMark(0, 0, 1, { front: 'currentColor', back: 'currentColor' })}</svg><span class="reader-name" aria-hidden="true">Palim</span>Open Shelf</a>`,
    '<div class="reading-options" dir="ltr">',
    '<div role="radiogroup" aria-label="Text size">',
    '<label title="Smaller text"><input type="radio" name="size" value="small" aria-label="Smaller text"/><span>A</span></label>',
    '<label title="Standard text"><input type="radio" name="size" value="standard" aria-label="Standard text" checked/><span>A</span></label>',
    '<label title="Larger text"><input type="radio" name="size" value="large" aria-label="Larger text"/><span>A</span></label>',
    '</div>',
    '<label title="Use a sans-serif typeface"><input type="checkbox" id="sans" aria-label="Use a sans-serif typeface"/><span>Sans</span></label>',
    '</div></div>',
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
  const cover = await rasterize(
    coverSvg(book.title, book.subtitle, book.creator, book.plain ? 'plain' : book.drawing),
  );
  file('EPUB/cover.png', cover, true);
  const rendered = new Map<string, BookFigure>();
  // Render sequentially to bound WASM image memory across a manuscript's figures.
  for (const [index, figure] of book.figures.entries()) {
    const asset = await figureAsset(figure, assets);
    const id = `fig-${figure.id}`;
    const filename = `${id}.${asset.type === 'image/png' ? 'png' : 'jpg'}`;
    file(`EPUB/${filename}`, asset.bytes, true);
    manifest.push({ id, href: filename, type: asset.type, properties: '' });
    rendered.set(figure.id, {
      figure,
      number: index + 1,
      filename,
      asset,
      values: figureValues(figure),
    });
  }
  for (const [index, chapter] of book.plain ? [] : book.chapters.entries()) {
    const href = `opener-${index + 1}.png`;
    // Transparent, so the reader's own page colour shows between the dots.
    const art = `<svg xmlns="http://www.w3.org/2000/svg" width="${OPENER.width}" height="${OPENER.height}"><path d="${openerArt(chapter.title)}" fill="${PALIM_PALETTE.ink}" shape-rendering="crispEdges"/></svg>`;
    file(`EPUB/${href}`, await rasterize(art, 'rgba(0,0,0,0)'), true);
    manifest.push({ id: `opener-${index + 1}`, href, type: 'image/png', properties: '' });
  }
  const spine: string[] = [],
    toc: ContentsEntry[] = [],
    loi: Illustration[] = [],
    preview: string[] = [],
    warnings: string[] = [];
  if (!coverCanDraw(book.title, book.subtitle, book.creator))
    warnings.push(
      'The cover cannot draw some characters in the title, subtitle or author, so those are missing from the cover image. The text inside the book is unaffected.',
    );
  const writePage = (id: string, title: string, body: string) => {
    const href = `${id}.xhtml`;
    const xml = xhtml(title, book.language, body, rtl);
    parseXml(xml);
    file(`EPUB/${href}`, xml);
    manifest.push({ id, href, type: 'application/xhtml+xml', properties: '' });
    return href;
  };
  const addPage = (id: string, title: string, body: string, sections?: SectionLink[]) => {
    const nextIndex = id.startsWith('chapter-') ? Number(id.slice(8)) : 0;
    const next = nextIndex ? book.chapters[nextIndex] : undefined;
    const previous = id === 'sources' ? book.chapters.length : nextIndex - 1;
    const previousLink =
      previous > 0
        ? `<a rel="prev" lang="en" xml:lang="en" href="chapter-${previous}.xhtml">Chapter ${previous}</a>`
        : '';
    const nextLink = (preview: boolean) => {
      const target = next
        ? `chapter-${nextIndex + 1}`
        : nextIndex && book.sources.length
          ? 'sources'
          : '';
      if (!target) return '';
      const href = preview ? '#' + target : target + '.xhtml';
      const lang = e(book.language);
      if (preview)
        return `<a class="turn" rel="next" href="${href}"><span lang="en">${next ? 'Next chapter' : 'Finally'}</span> <strong${next ? '' : ' lang="en"'}>${next ? e(next.title) : 'Sources'}</strong></a>`;
      const label = next
        ? `Next chapter · <span lang="${lang}" xml:lang="${lang}">${e(next.title)}</span>`
        : 'Sources';
      return `<a class="next" rel="next" href="${href}" lang="en" xml:lang="en">${label}</a>`;
    };
    const epubBody =
      id === 'title'
        ? body
        : body.replace(
            /<\/section>$/,
            () =>
              `<footer class="chapter-end">${nextLink(false)}<div class="chapter-links">${previousLink}${book.figures.length ? '<a lang="en" xml:lang="en" href="nav.xhtml#loi">Figures</a>' : ''}<a lang="en" xml:lang="en" href="nav.xhtml#toc">Contents</a></div></footer></section>`,
          );
    const href = writePage(id, title, epubBody);
    spine.push(id);
    toc.push({ title, href, sections });
    if (id === 'title') return;
    const previewBody = body
      // The reader draws openers itself, so they follow its light and dark themes.
      .replace(
        /<img class="opener"[^>]*>/,
        () =>
          `<svg class="opener" aria-hidden="true" viewBox="0 0 ${OPENER.width} ${OPENER.height}"><path d="${openerArt(title)}"/></svg>`,
      )
      .replace(/<\/section>$/, () => nextLink(true) + '</section>')
      .replace('<section ', () => `<section tabindex="-1" aria-label="${e(title)}" `)
      .replace(/ epub:type="(?:chapter|bibliography|noteref|footnote)"/g, '')
      .replaceAll('<aside id=', '<aside tabindex="-1" id=')
      .replace(
        /<a class="read-values" [^>]*href="values-([a-z0-9-]+)\.xhtml">([^<]+)<\/a>/g,
        (_, figureId: string, action: string) =>
          `<details class="values"><summary lang="en">${action}</summary>${rendered.get(figureId)!.values}</details>`,
      )
      .replaceAll('href="nav.xhtml#illustration-', 'href="#illustration-')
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
      '<p class="title-links" lang="en" xml:lang="en"><a href="chapter-1.xhtml">Start reading</a><a href="nav.xhtml#toc">Contents</a></p>',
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
      book.plain,
    );
    addPage(`chapter-${index + 1}`, chapter.title, chapterPage.html, chapterPage.sections);
    for (const { figure: fig, number, filename, values: valueBody } of chapterPage.newFigures) {
      if (valueBody) {
        const id = `values-${fig.id}`;
        const title = `Figure ${number}`;
        const back = `chapter-${index + 1}.xhtml#fig-${fig.id}`;
        writePage(
          id,
          title,
          `<section class="values"><h1 lang="en" xml:lang="en">${title}</h1><p class="value-caption">${e(fig.caption)}</p>${valueBody}${chartSource(fig)}<p class="return"><a lang="en" xml:lang="en" href="${back}">Back to figure ${number}</a></p></section>`,
        );
      }
      loi.push({
        id: fig.id,
        caption: fig.caption,
        number,
        filename,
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
          `<li><p class="source-host" dir="ltr">${e(new URL(entry.url).host)}</p><p><a href="${e(entry.url)}">${e(entry.title)}</a></p>${entry.note ? `<p>${e(entry.note)}</p>` : ''}</li>`,
      ),
      '</ol></section>',
    ].join('');
    addPage('sources', 'Sources and further reading', sourcesPage);
  }
  const entries = toc.map(({ href, title, sections }, index) => {
    const lang = href === 'sources.xhtml' ? ' lang="en" xml:lang="en"' : '';
    const number = href.startsWith('chapter-')
      ? `<span class="ordinal" dir="ltr">${String(index).padStart(2, '0')}</span> `
      : '';
    return `<li${number ? '' : ' class="front-back"'}><a href="${href}"${lang}>${number}${e(title)}</a>${sectionList(sections, href)}</li>`;
  });
  const loiNav = loi.length
    ? `<nav epub:type="loi" id="loi"><h2>Figures</h2><ol lang="${e(book.language)}" xml:lang="${e(book.language)}">${loi.map((item) => `<li><a id="illustration-${item.number}" href="chapter-${item.chapter}.xhtml#fig-${item.id}"><img src="${item.filename}" alt=""/><span class="legend"><span lang="en" xml:lang="en" dir="ltr">${illustrationLabel(item, book.chapters.length)}</span> ${e(item.caption)}</span></a></li>`).join('')}</ol></nav>`
    : '';
  file(
    'EPUB/nav.xhtml',
    xhtml(
      'Contents',
      'en',
      `<section id="toc"><h1>Contents</h1>${loiNav ? '<p class="index-links"><a href="#loi">Figures</a></p>' : ''}<nav epub:type="toc" title="Contents"><ol lang="${e(book.language)}" xml:lang="${e(book.language)}">${entries.join('')}</ol></nav></section>` +
        loiNav +
        (loiNav ? '<p class="index-links"><a href="#toc">Back to contents</a></p>' : '') +
        '<nav epub:type="landmarks" hidden="hidden"><h2>Book navigation</h2><ol>' +
        '<li><a epub:type="titlepage" href="title.xhtml">Title page</a></li>' +
        '<li><a epub:type="toc" href="nav.xhtml#toc">Contents</a></li>' +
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
      `<dc:title>${e(book.title)}</dc:title>`,
      `<dc:language>${e(book.language)}</dc:language>`,
      book.creator ? `<dc:creator>${e(book.creator)}</dc:creator>` : '',
      book.description ? `<dc:description>${e(book.description)}</dc:description>` : '',
      `<meta property="dcterms:modified">${modified}</meta>`,
      '<meta property="rendition:layout">reflowable</meta>',
      '</metadata><manifest>',
      ...manifest.map(
        (item) =>
          `<item id="${item.id}" href="${item.href}" media-type="${item.type}"${item.properties ? ` properties="${item.properties}"` : ''}/>`,
      ),
      rtl ? '</manifest><spine page-progression-direction="rtl">' : '</manifest><spine>',
      ...spine.map((id) => `<itemref idref="${id}"/>`),
      '<itemref idref="nav" linear="no"/>',
      ...Array.from(rendered.values(), ({ figure, values }) =>
        values ? `<itemref idref="values-${figure.id}" linear="no"/>` : '',
      ),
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
      entry.previewUrl ??= dataUrl(entry.asset.type, entry.asset.bytes);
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
    wordCount: book.chapters.reduce(
      (n, c) => n + c.markdown.split(/\s+/).filter(Boolean).length,
      0,
    ),
    warnings,
  };
}
