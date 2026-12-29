import { coverArt } from '../public/cover-art.js';
import { render } from 'pele';
import { escapeXml as e, parseXml } from './xml.js';
import { invariant, PalimError } from './errors.js';
import { PALIM_FONTS, PALIM_PALETTE } from './book-styles.js';
import type { Figure } from './schema.js';

export interface Asset {
  bytes: Uint8Array;
  type: 'image/png' | 'image/jpeg';
}

const FONT = e(PALIM_FONTS.reading);
const INK = PALIM_PALETTE.ink;
const SOFT = PALIM_PALETTE.inkSoft;
const MUTED = PALIM_PALETTE.muted;
const LINE = PALIM_PALETTE.line;
const INSET = PALIM_PALETTE.inset;
const FIELD = PALIM_PALETTE.field;

export function staticSvg(svg: string): string {
  const vars: Record<string, string> = {
    _bg: PALIM_PALETTE.field,
    _fg: PALIM_PALETTE.ink,
    _m: PALIM_PALETTE.muted,
    _l: PALIM_PALETTE.ink,
    _s: PALIM_PALETTE.previewPaper,
    _a: PALIM_PALETTE.inset,
    _b: PALIM_PALETTE.muted,
    _c: PALIM_PALETTE.inkSoft,
    _r: '2px',
    _fm: PALIM_FONTS.reading,
  };
  svg = svg
    .replace(/var\((--_[a-z]+)\)/g, (_, k: string) => vars[k.slice(2)] ?? PALIM_PALETTE.ink)
    .replace(/var\(--pele-[a-z0-9-]+,\s*([^()]+)\)/g, '$1')
    .replace(/--_[a-z]+:[^;]+;?/g, '');
  invariant(svg.length < 180_000, 'FIGURE_TOO_LARGE', 'Split this figure into smaller diagrams.');
  const doc = parseXml(svg);
  const nodes = doc.getElementsByTagName('*');
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes.item(i)!;
    invariant(
      !['script', 'foreignObject', 'iframe', 'image', 'use', 'a', 'animate', 'set'].includes(
        node.localName ?? node.tagName,
      ),
      'UNSAFE_FIGURE',
      'The figure contains unsupported interactive or remote content.',
    );
    for (let j = 0; j < node.attributes.length; j++) {
      const attr = node.attributes.item(j)!;
      if (attr.name === 'xmlns' && attr.value === 'http://www.w3.org/2000/svg') continue;
      invariant(
        !/^on/i.test(attr.name) &&
          !/(?:href|src)$/i.test(attr.name) &&
          !/@import|javascript:|https?:\/\/|url\s*\(/i.test(
            attr.value.replace(/url\(#[a-z0-9_-]+\)/gi, ''),
          ),
        'UNSAFE_FIGURE',
        'Remote references and event handlers are not allowed in figures.',
      );
    }
  }
  return svg;
}

// resvg checks the intrinsic dimensions before scaling the output to 1200px.
function viewport(width: number, height: number) {
  const scale = Math.min(1, 1200 / width);
  return `width="${Math.round(width * scale)}" height="${Math.round(height * scale)}" viewBox="0 0 ${width} ${height}"`;
}

function wrapWideSvg(inner: string, width: number, height: number): string {
  // Rotate a wide landscape plate 90deg clockwise onto a portrait e-ink page.
  const margin = 44;
  const outW = height + margin;
  const outH = width;
  return `<svg xmlns="http://www.w3.org/2000/svg" ${viewport(outW, outH)} font-family="${FONT}"><rect width="${outW}" height="${outH}" fill="${FIELD}"/><g transform="translate(${height + margin / 2}, 0) rotate(90)">${inner}</g><text x="20" y="${Math.round(outH / 2)}" text-anchor="middle" font-size="16" fill="${MUTED}" transform="rotate(90 20 ${Math.round(outH / 2)})">Wide plate · rotated 90°</text></svg>`;
}

function pinBadge(cx: number, cy: number, index: number): string {
  return `<circle cx="${cx}" cy="${cy}" r="14" fill="${FIELD}" stroke="${INK}" stroke-width="2"/><text x="${cx}" y="${cy + 6}" text-anchor="middle" font-size="17" font-weight="700" fill="${INK}">${index + 1}</text>`;
}

function annotatedPlate(
  marks: string[],
  width: number,
  height: number,
  pins: ReadonlyArray<{ note: string }> = [],
) {
  if (!pins.length) return plate(marks, width, height);
  marks.push(`<path d="M36 ${height}H${width - 36}" stroke="${LINE}" stroke-width="2"/>`);
  let x = 36;
  let y = height + 32;
  for (const [i, pin] of pins.entries()) {
    const lines = wrapLabel(pin.note, 19, width - 108);
    const span = labelWidth(lines[0]!, 19) + 36;
    if (x > 36 && (lines.length > 1 || x + span > width - 36)) {
      x = 36;
      y += 36;
    }
    marks.push(pinBadge(x + 14, y - 6, i));
    for (const [j, line] of lines.entries()) {
      if (j) y += 26;
      marks.push(`<text x="${x + 36}" y="${y}" font-size="19" fill="${SOFT}">${e(line)}</text>`);
    }
    x += lines.length > 1 ? width : span + 28;
  }
  return plate(marks, width, y + 24);
}

// Every primitive ends as the same field, marks and shell; only the geometry above differs.
function plate(marks: string[], width: number, height: number) {
  const inner = `<rect width="${width}" height="${height}" fill="${FIELD}"/>${marks.join('')}`;
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" ${viewport(width, height)} font-family="${FONT}">${inner}</svg>`,
    width,
    height,
  };
}

// Upper bounds in em for the bundled Manrope weights. Keep wide glyphs and
// long unbroken labels inside their own columns without browser font APIs.
function labelWidth(text: string, size: number): number {
  let width = 0;
  for (const ch of text) {
    if (ch === ' ') width += 0.25;
    else if ("'Iijl!,.:;f|".includes(ch)) width += 0.4;
    else if ('"()*-/1[]rt{}'.includes(ch)) width += 0.5;
    else if ('+357?EFJLacksvxyz'.includes(ch)) width += 0.6;
    else if ('$&024689<>ABKPRSTVXYZ^_bdeghnopqu'.includes(ch)) width += 0.7;
    else if ('=CDGHNOQU~'.includes(ch)) width += 0.8;
    else width += 1.05;
  }
  return Math.ceil(width * size);
}

function wrapLabel(text: string, size: number, width: number, measure = labelWidth): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.trim().split(/\s+/u)) {
    const joined = line ? line + ' ' + word : word;
    if (measure(joined, size) <= width) {
      line = joined;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const ch of word) {
      if (measure(line + ch, size) > width) {
        lines.push(line);
        line = '';
      }
      line += ch;
    }
  }
  lines.push(line);
  return lines;
}

// Advance widths of Manrope Semibold, the cover title face, less its tracking.
const COVER_TRACKING = 0.035;
function titleWidth(text: string, size: number): number {
  let width = 0;
  for (const ch of text) {
    if (" .,;:'ijlI|!".includes(ch)) width += 0.34;
    else if ('frt()-"1/'.includes(ch)) width += 0.45;
    else if (/[a-z0-9]/.test(ch)) width += 'mw'.includes(ch) ? 0.89 : 0.63;
    else if (/[A-Z]/.test(ch)) width += 'MW'.includes(ch) ? 0.97 : 0.75;
    else width += labelWidth(ch, 100) / 100;
    width -= COVER_TRACKING;
  }
  return Math.ceil(width * size);
}

// Least-squares label positions. Subtract cumulative widths to turn the
// no-overlap constraints into monotone offsets, pool adjacent violations,
// then restore each width. Inputs are in anchor order and fit the interval.
function placeLabels(items: { center: number; size: number }[], start: number, end: number) {
  let used = 0;
  const pools: { sum: number; count: number }[] = [];
  const edges = items.map(({ center, size }) => {
    const edge = used;
    used += size;
    const pool = { sum: center - edge - size / 2, count: 1 };
    while (pools.length) {
      const left = pools.at(-1)!;
      if (left.sum / left.count <= pool.sum / pool.count) break;
      pool.sum += left.sum;
      pool.count += left.count;
      pools.pop();
    }
    pools.push(pool);
    return edge;
  });
  const offsets = pools.flatMap(({ sum, count }) =>
    Array<number>(count).fill(Math.max(start, Math.min(end - used, sum / count))),
  );
  return edges.map((edge, i) => edge + offsets[i]!);
}

// Choose a readable 1, 2, 2.5, 5 or 10 multiple of a power of ten.
// Work in integer tick indices so repeated addition cannot drift off zero.
function plotTicks(low: number, high: number) {
  const raw = (high - low) / 5;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((n) => n * power >= raw) ?? 10) * power;
  const first = Math.ceil(low / step - 1e-10);
  const last = Math.floor(high / step + 1e-10);
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || last - first > 8)
    return [low, high];
  const ticks = Array.from({ length: last - first + 1 }, (_, i) =>
    Number(((first + i) * step).toPrecision(14)),
  );
  return ticks.length >= 2 &&
    new Set(ticks).size === ticks.length &&
    ticks[0]! >= low &&
    ticks.at(-1)! <= high
    ? ticks
    : [low, high];
}

function renderPlot(figure: Extract<Figure, { kind: 'plot' }>): {
  svg: string;
  width: number;
  height: number;
} {
  const width = 960;
  const labelW = Math.min(280, Math.max(120, ...figure.series.map((s) => labelWidth(s.label, 20))));
  const padR = labelW + 70;
  const labels = figure.series
    .map((series, i) => {
      const lines = wrapLabel(series.label, 20, labelW);
      return { i, lines, end: series.values.at(-1)!, height: lines.length * 25 + 10 };
    })
    .sort((a, b) => b.end - a.end);
  const remaining = labels.reduce((sum, label) => sum + label.height, 0);
  const units = figure.yUnit ? wrapLabel(figure.yUnit, 20, width - 64) : [];
  const padT = 32 + units.length * 30;
  const plotH = Math.max(260, remaining);
  const baseY = padT + plotH;
  const allVals = [
    ...figure.series.flatMap((s) =>
      s.values.flatMap((v, idx) => {
        const b = s.band?.[idx] ?? 0;
        return [v - b, v + b];
      }),
    ),
    ...(figure.thresholds?.map((t) => t.at) ?? []),
  ];
  const minVal = figure.yRange ? figure.yRange[0] : Math.min(0, ...allVals);
  const maximum = figure.yRange ? figure.yRange[1] : Math.max(0, ...allVals);
  const maxVal = maximum === minVal ? minVal + 1 : maximum;
  invariant(
    allVals.every(Number.isFinite),
    'FIGURE_TOO_DENSE',
    'Reduce the values or uncertainty in this plot.',
  );
  const ticks = plotTicks(minVal, maxVal);
  const padL = Math.max(54, ...ticks.map((n) => labelWidth(String(n), 18) + 36));
  const plotW = width - padL - padR;
  // Scale before subtracting if opposite extremes would overflow.
  const scale = Number.isFinite(maxVal - minVal) ? 1 : 2;
  const span = maxVal / scale - minVal / scale;
  const yOf = (v: number) => Math.round(baseY - ((v / scale - minVal / scale) / span) * plotH);
  const maxLen = Math.max(...figure.series.map((s) => s.values.length));
  const xOf = (idx: number, len: number) =>
    Math.round(padL + (len <= 1 ? 0 : (idx / (len - 1)) * plotW));

  const marks: string[] = [];
  units.forEach((line, i) =>
    marks.push(
      `<text x="24" y="${28 + i * 30}" font-size="20" font-weight="600" fill="${SOFT}">${e(line)}</text>`,
    ),
  );
  for (const tick of ticks) {
    const y = yOf(tick);
    marks.push(
      `<text x="${padL - 22}" y="${y + 6}" text-anchor="end" font-size="18" fill="${MUTED}">${tick}</text>`,
    );
    if (y !== baseY)
      marks.push(
        `<path d="M${padL} ${y}h${plotW}" stroke="${tick === 0 ? MUTED : LINE}" stroke-width="1.5"/>`,
      );
  }
  for (const t of figure.thresholds ?? []) {
    const ty = yOf(t.at);
    marks.push(
      `<line x1="${padL}" y1="${ty}" x2="${padL + plotW}" y2="${ty}" stroke="${MUTED}" stroke-width="1.5" stroke-dasharray="5 5"/>`,
    );
  }
  marks.push(
    `<line x1="${padL}" y1="${baseY}" x2="${padL + plotW}" y2="${baseY}" stroke="${INK}" stroke-width="1.5"/>`,
  );

  const bands: string[] = [];
  for (const [sIdx, s] of figure.series.entries()) {
    const pts = s.values.map((v, i) => [xOf(i, s.values.length), yOf(v)] as const);
    if (s.band && s.band.length === s.values.length) {
      const upper = s.values.map((v, i) => `${xOf(i, s.values.length)},${yOf(v + s.band![i]!)}`);
      const lower = [...s.values]
        .reverse()
        .map(
          (v, r) =>
            `${xOf(s.values.length - 1 - r, s.values.length)},${yOf(v - s.band![s.values.length - 1 - r]!)}`,
        );
      bands.push(`<polygon points="${[...upper, ...lower].join(' ')}" fill="${INSET}"/>`);
    }
    const pattern = s.style
      ? { solid: '', dashed: '7 5', dotted: '2 5' }[s.style]
      : ['', '12 5', '2 5', '12 4 2 4', '6 4', '14 4 3 4 3 4'][sIdx];
    const dash = pattern ? ` stroke-dasharray="${pattern}"` : '';
    const stroke = sIdx === 0 ? INK : MUTED;
    const sw = sIdx === 0 ? 3 : 2;
    const d = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
    marks.push(`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${sw}"${dash}/>`);
  }
  marks.unshift(...bands);
  const tops = placeLabels(
    labels.map((label) => ({ center: yOf(label.end), size: label.height })),
    padT,
    baseY,
  );
  const edge = padL + plotW;
  for (const [index, { i, lines, end }] of labels.entries()) {
    const y = yOf(end);
    const top = tops[index]!;
    const mid = top + labels[index]!.height / 2;
    const stroke = i === 0 ? INK : MUTED;
    marks.push(
      `<path d="M${edge} ${y}L${edge + 36} ${mid}h8" stroke="${stroke}" stroke-width="1.5" fill="none"/>`,
    );
    lines.forEach((line, j) =>
      marks.push(
        `<text x="${edge + 52}" y="${top + 24 + 25 * j}" font-size="20" font-weight="${i === 0 ? '800' : '600'}" fill="${stroke}">${e(line)}</text>`,
      ),
    );
  }

  for (const [pIdx, p] of (figure.pins ?? []).entries()) {
    // The schema rejects pins whose series index is out of range.
    const s = figure.series[p.series ?? 0]!;
    const idx = Math.max(0, Math.min(s.values.length - 1, Math.round(p.at)));
    const cx = xOf(idx, s.values.length);
    const cy = yOf(s.values[idx]!);
    marks.push(pinBadge(cx, cy, pIdx));
  }

  const xLabels = figure.xLabels ?? ['1', String(maxLen)];
  const step = plotW / (xLabels.length - 1);
  let axisBottom = baseY;
  for (const [i, label] of xLabels.entries()) {
    const x = xOf(i, xLabels.length);
    // Each tick owns the interval to the midpoints of its neighbours.
    const left = i === 0 ? 12 : x - step / 2 + 5;
    const right = i === xLabels.length - 1 ? width - 12 : x + step / 2 - 5;
    const lines = wrapLabel(label, 18, right - left);
    const half = Math.max(...lines.map((line) => labelWidth(line, 18))) / 2;
    const tx = Math.max(left + half, Math.min(x, right - half));
    marks.push(`<path d="M${x} ${baseY}v7" stroke="${INK}" stroke-width="2"/>`);
    lines.forEach((line, j) =>
      marks.push(
        `<text x="${tx}" y="${baseY + 31 + j * 23}" text-anchor="middle" font-size="18" fill="${MUTED}">${e(line)}</text>`,
      ),
    );
    axisBottom = Math.max(axisBottom, baseY + lines.length * 23 + 8);
  }
  for (const threshold of figure.thresholds ?? []) {
    axisBottom += 34;
    marks.push(
      `<path d="M24 ${axisBottom - 6}h40" stroke="${MUTED}" stroke-width="2" stroke-dasharray="5 5"/>`,
    );
    for (const [i, line] of wrapLabel(
      `${threshold.label} · ${threshold.at}`,
      20,
      width - 110,
    ).entries()) {
      if (i) axisBottom += 26;
      marks.push(`<text x="78" y="${axisBottom}" font-size="20" fill="${SOFT}">${e(line)}</text>`);
    }
  }
  return annotatedPlate(marks, width, axisBottom + 22, figure.pins);
}

function renderGraph(figure: Extract<Figure, { kind: 'graph' }>): {
  svg: string;
  width: number;
  height: number;
} {
  const width = 960;
  const padX = 88;
  const n = figure.nodes.length;
  const coords = new Map<string, { x: number; y: number }>();

  let height = 300;
  if (figure.layout === 'ring') {
    height = 380;
    const cx = width / 2;
    const cy = 180;
    const rx = 280;
    const ry = 115;
    figure.nodes.forEach((node, i) => {
      const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
      coords.set(node.id, {
        x: Math.round(cx + Math.cos(angle) * rx),
        y: Math.round(cy + Math.sin(angle) * ry),
      });
    });
  } else {
    const laneSet = new Set(figure.nodes.map((node) => node.lane ?? 0));
    const lanes = [...laneSet].sort((a, b) => a - b);
    const laneCenter = 155;
    const laneStep = 96;
    const mainNodes = figure.nodes.filter((node) => (node.lane ?? 0) === 0);
    const cols = Math.max(mainNodes.length, 2);
    const stepX = (width - padX * 2) / Math.max(cols - 1, 1);
    const mainIdx = new Map<string, number>();
    mainNodes.forEach((node, idx) => mainIdx.set(node.id, idx));

    figure.nodes.forEach((node, i) => {
      const lane = node.lane ?? 0;
      const col =
        lane === 0
          ? (mainIdx.get(node.id) ?? i)
          : Math.min(cols - 1, Math.max(0.5, (i / Math.max(n - 1, 1)) * (cols - 1)));
      const y = laneCenter + lane * laneStep;
      coords.set(node.id, { x: Math.round(padX + col * stepX), y: Math.round(y) });
    });
    const ys = [...coords.values()].map((c) => c.y);
    const minY = Math.min(...ys);
    const shiftY = minY < 76 ? 76 - minY : 0;
    if (shiftY) {
      for (const c of coords.values()) c.y += shiftY;
    }
    const maxY = Math.max(...[...coords.values()].map((c) => c.y));
    height = Math.max(260, maxY + (lanes.length > 1 ? 82 : 90));
  }

  const marks: string[] = [];
  for (const edge of figure.edges) {
    // The schema rejects edges and pins that reference missing nodes.
    const a = coords.get(edge.from)!;
    const b = coords.get(edge.to)!;
    const dash = edge.style === 'dashed' ? ' stroke-dasharray="6 5"' : '';
    const stroke = edge.style === 'dashed' ? MUTED : INK;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const radius =
      figure.nodes.find((node) => node.id === edge.to)!.emphasis === 'terminal' ? 22 : 18;
    // End each curve at the rim, with the arrow aligned to the final tangent.
    const bend = dx && dy ? Math.sign(dx) * Math.min(60, Math.abs(dy) / 2) : 0;
    const cx = (a.x + b.x) / 2;
    const cy = (a.y + b.y) / 2 - bend;
    const loop = edge.from === edge.to;
    const angle = loop ? Math.PI * 0.75 : Math.atan2(b.y - cy, b.x - cx);
    const x = Math.round(b.x - radius * Math.cos(angle));
    const y = Math.round(b.y - radius * Math.sin(angle));
    const path = loop
      ? `M${a.x - 12} ${a.y - 12} c-48 -57 72 -57 ${x - a.x + 12} ${y - a.y + 12}`
      : `M${a.x} ${a.y} Q${cx} ${cy} ${x} ${y}`;
    marks.push(
      `<path d="${path}" fill="none" stroke="${stroke}" stroke-width="3"${dash}/>`,
      `<path transform="translate(${x} ${y}) rotate(${Math.round((angle * 180) / Math.PI)})" d="M-13 -7L0 0L-13 7Z" fill="${stroke}"/>`,
    );
    if (edge.label) {
      const tx = Math.round(cx);
      const ty = loop ? a.y - 60 : Math.round(cy + bend / 2);
      const lines = wrapLabel(edge.label, 20, Math.min(320, 2 * Math.min(tx, width - tx) - 24));
      for (const [j, line] of lines.entries()) {
        const w = labelWidth(line, 20) + 12;
        const baseline = Math.max(24, ty - 12 - 25 * (lines.length - 1)) + 25 * j;
        marks.push(
          `<rect x="${tx - w / 2}" y="${baseline - 19}" width="${w}" height="24" fill="${FIELD}"/>`,
          `<text x="${tx}" y="${baseline}" text-anchor="middle" font-size="20" fill="${SOFT}">${e(line)}</text>`,
        );
      }
    }
  }

  for (const node of figure.nodes) {
    const c = coords.get(node.id)!;
    const stroke = node.emphasis === 'muted' ? MUTED : INK;
    if (node.emphasis === 'terminal') {
      marks.push(
        `<circle cx="${c.x}" cy="${c.y}" r="20" fill="${FIELD}" stroke="${INK}" stroke-width="2.5"/>`,
        `<circle cx="${c.x}" cy="${c.y}" r="12" fill="${INK}"/>`,
      );
    } else {
      marks.push(
        `<circle cx="${c.x}" cy="${c.y}" r="16" fill="${FIELD}" stroke="${stroke}" stroke-width="2.5"/>`,
      );
    }
    const labelY = (node.lane ?? 0) < 0 ? c.y - 28 : c.y + 40;
    marks.push(
      `<text x="${c.x}" y="${labelY}" text-anchor="middle" font-size="20" font-weight="${node.emphasis === 'terminal' ? '700' : '500'}" fill="${stroke}">${e(node.label)}</text>`,
    );
  }

  for (const [pIdx, p] of (figure.pins ?? []).entries()) {
    const c = coords.get(p.at)!;
    marks.push(pinBadge(c.x + (c.x < width / 2 ? -28 : 28), c.y - 20, pIdx));
  }

  return annotatedPlate(marks, width, height, figure.pins);
}

function renderTrace(figure: Extract<Figure, { kind: 'trace' }>) {
  const width = 760;
  const left = 32;
  const right = width - left;
  const span = right - left;
  const thresholds = figure.thresholds ?? [];
  const pins = figure.pins ?? [];
  const times = [...thresholds, ...pins].map((point) => point.at);
  const start = Math.min(0, ...times);
  const end = Math.max(
    figure.total ?? 0,
    ...figure.lanes.map((lane) => lane.start + lane.duration),
    ...times,
  );
  invariant(
    Number.isFinite(end - start),
    'INVALID_DIAGRAM',
    'Reduce the time range of this trace.',
  );
  const x = (time: number) => left + Math.round(((time - start) / (end - start)) * span);
  const marks: string[] = [];
  let y = 36;
  const text = (value: string, at: number, size: number, anchor = 'start', ink: string = INK) =>
    marks.push(
      `<text x="${at}" y="${y}" text-anchor="${anchor}" font-size="${size}" font-weight="600" fill="${ink}">${e(value)}</text>`,
    );

  // Keep the scale and durations in one unit, including sub-unit intervals.
  text(figure.unit, left, 24, 'start', SOFT);
  y += 40;
  const middle = (start + end) / 2;
  const from = String(start);
  const to = String(end);
  text(from, left, 22);
  if (labelWidth(from, 22) + labelWidth(to, 22) > span - 16) y += 28;
  else if (
    middle > start &&
    middle < end &&
    Math.max(labelWidth(from, 22), labelWidth(to, 22)) + labelWidth(String(middle), 22) / 2 <
      span / 2 - 16
  )
    text(String(middle), width / 2, 22, 'middle', SOFT);
  text(to, right, 22, 'end');
  y += 14;
  marks.push(`<path d="M${left} ${y}h${span}" stroke="${SOFT}" stroke-width="2"/>`);
  for (let i = 0; i <= 8; i++) {
    marks.push(
      `<path d="M${left + (i * span) / 8} ${y}v${i % 4 ? 6 : 12}" stroke="${SOFT}" stroke-width="2"/>`,
    );
  }
  y += 54;
  for (const lane of figure.lanes) {
    const duration = String(lane.duration);
    const room = span - labelWidth(duration, 24) - 24;
    const lines = wrapLabel(lane.label, 26, room < span / 2 ? span : room);
    for (const line of lines) {
      text(line, left, 26);
      y += 32;
    }
    if (room >= span / 2) y -= 32;
    text(duration, right, 24, 'end', SOFT);
    y += 16;
    const bx = x(lane.start);
    const bw = x(lane.start + lane.duration) - bx;
    const fill = lane.style === 'outline' ? FIELD : lane.style === 'muted' ? MUTED : INK;
    marks.push(
      `<rect x="${left}" y="${y}" width="${span}" height="18" rx="4" fill="${LINE}"/>`,
      `<rect x="${Math.min(bx, right - 2)}" y="${y}" width="${Math.max(2, bw)}" height="18" rx="${Math.min(4, bw / 2)}" fill="${fill}" stroke="${lane.style === 'outline' ? INK : 'none'}" stroke-width="2"/>`,
    );
    for (const point of thresholds)
      marks.push(
        `<path d="M${x(point.at)} ${y - 5}v28" stroke="${INK}" stroke-width="2" stroke-dasharray="4 3"/>`,
      );
    y += 48;
    if (lane.note)
      for (const line of wrapLabel(lane.note, 22, span)) {
        text(line, left, 22, 'start', SOFT);
        y += 28;
      }
    y += 16;
  }

  // Separate rows keep coincident thresholds and pins legible.
  for (const point of thresholds) {
    marks.push(
      `<path d="M${left} ${y - 20}h${span}" stroke="${LINE}" stroke-width="2"/>`,
      `<path d="M${x(point.at)} ${y - 28}v16" stroke="${INK}" stroke-width="3"/>`,
    );
    y += 12;
    for (const line of wrapLabel(`${point.label} · ${point.at} ${figure.unit}`, 22, span)) {
      text(line, left, 22);
      y += 28;
    }
    y += 14;
  }
  if (pins.length) {
    const rows: number[] = [];
    for (const { pin, i } of pins
      .map((pin, i) => ({ pin, i }))
      .sort((a, b) => a.pin.at - b.pin.at)) {
      const px = x(pin.at);
      let row = rows.findIndex((last) => px - last >= 36);
      if (row < 0) row = rows.length;
      rows[row] = px;
      marks.push(pinBadge(px, y + row * 36, i));
    }
    y += rows.length * 36;
  }
  return annotatedPlate(
    marks,
    width,
    y - 8,
    pins.map((pin) => ({ note: `${pin.at} ${figure.unit} · ${pin.note}` })),
  );
}

function renderAnatomy(figure: Extract<Figure, { kind: 'anatomy' }>): {
  svg: string;
  width: number;
  height: number;
} {
  const width = 960;
  const hasOffset = figure.rows.some((r) => r.offset);
  const padL = hasOffset ? 136 : 44;
  const padR = 44;
  const padT = figure.scale?.length ? 52 : 28;
  const rowH = 66;
  const boxH = 50;
  const trackW = width - padL - padR;

  const marks: string[] = [];
  if (figure.scale?.length) {
    figure.scale.forEach((lbl, i) => {
      const sx = Math.round(padL + (i / (figure.scale!.length - 1)) * trackW);
      const anchor = i === 0 ? 'start' : i === figure.scale!.length - 1 ? 'end' : 'middle';
      marks.push(
        `<text x="${sx}" y="${padT - 16}" text-anchor="${anchor}" font-size="18" fill="${MUTED}">${e(lbl)}</text>`,
      );
    });
  }

  const fieldCenters = new Map<string, { x: number; y: number }>();
  figure.rows.forEach((row, rIdx) => {
    const y = padT + rIdx * rowH;
    if (row.offset) {
      marks.push(
        `<text x="36" y="${y + 32}" font-size="19" fill="${MUTED}">${e(row.offset)}</text>`,
      );
    }
    const totalSpan = row.fields.reduce((acc, f) => acc + f.span, 0) || 1;
    let cursor = padL;
    row.fields.forEach((field, fIdx) => {
      const fw =
        fIdx === row.fields.length - 1
          ? padL + trackW - cursor
          : Math.round((field.span / totalSpan) * trackW);
      const isFilled = field.emphasis === 'filled';
      const fill = isFilled ? INK : field.emphasis === 'muted' ? INSET : FIELD;
      const textFill = isFilled ? FIELD : INK;
      marks.push(
        `<rect x="${cursor}" y="${y}" width="${fw}" height="${boxH}" fill="${fill}" stroke="${INK}" stroke-width="1.5"/>`,
        `<text x="${Math.round(cursor + fw / 2)}" y="${y + 32}" text-anchor="middle" font-size="20" font-weight="${isFilled ? '600' : '500'}" fill="${textFill}">${e(field.label)}</text>`,
      );
      fieldCenters.set(field.label, { x: Math.round(cursor + fw / 2), y });
      cursor += fw;
    });
  });

  for (const [pIdx, p] of (figure.pins ?? []).entries()) {
    const c = fieldCenters.get(p.at)!;
    marks.push(pinBadge(c.x, c.y, pIdx));
  }

  return annotatedPlate(marks, width, padT + figure.rows.length * rowH + 20, figure.pins);
}

// Use the same operands for the plate and its reflowable text.
// Manrope lacks the approximation glyph. Keep the mark visible in raster artwork.
function approximation(x: number, y: number, size: number, color: string, value: string) {
  return `<path transform="translate(${x} ${y}) scale(${size / 30})" d="M0 1q5-5 11 0t11 0M0 9q5-5 11 0t11 0" fill="none" stroke="${color}" stroke-width="2.5"><title>≈ ${e(value)}</title></path>`;
}

export function equationParts(figure: Extract<Figure, { kind: 'equation' }>) {
  const fraction = figure.fraction;
  const left = [figure.lhs ? figure.lhs + ' =' : '', fraction ? figure.prefix : figure.expression]
    .filter(Boolean)
    .join(' ');
  const right = fraction ? (figure.suffix ?? '') : '';
  const grouped = Boolean(figure.prefix || (right && !/^[≈=<>≤≥]/.test(right)));
  return { left, fraction, right, grouped };
}

function renderEquation(figure: Extract<Figure, { kind: 'equation' }>): {
  svg: string;
  width: number;
  height: number;
} {
  const { left, fraction, right, grouped } = equationParts(figure);
  // Solve the width of the entire expression in em before positioning its
  // fraction. Reserve the same side bearing at both ends of the plate.
  const em = (text: string) => labelWidth(text, 1000) / 1000;
  const bar = fraction ? Math.max(em(fraction.numerator), em(fraction.denominator)) + 0.6 : 0;
  const gap = grouped ? 1.2 : 0.4;
  const extent = em(left) + em(right) + (fraction ? bar + 2 * gap : 0);
  const terms = figure.terms ?? [];
  // Let shorter formulas occupy the page. Each annotation needs enough
  // horizontal room for a line of text before we start wrapping it.
  const rows = Math.max(
    ...['top', 'bottom'].map((side) => terms.filter((term) => term.position === side).length),
  );
  const width = Math.min(960, Math.max(520, Math.ceil(64 + extent * 52), 32 + rows * 220));
  const marks: string[] = [];
  const annotations = (side: 'top' | 'bottom') => {
    const row = terms
      .map((term, i) => ({ ...term, at: term.at ?? (i + 1) / (terms.length + 1) }))
      .filter((term) => term.position === side)
      .sort((a, b) => a.at - b.at);
    const room = Math.floor((width - 32) / Math.max(1, row.length)) - 20;
    const labels = row.map((term) => {
      const lines = wrapLabel(term.label, 22, room);
      return {
        lines,
        center: width * (0.15 + term.at * 0.7),
        size: 20 + Math.max(...lines.map((line) => labelWidth(line, 22))),
      };
    });
    const lefts = placeLabels(labels, 16, width - 16);
    return {
      labels,
      lefts,
      height: labels.length ? 56 + 28 * Math.max(...labels.map((label) => label.lines.length)) : 0,
    };
  };
  const above = annotations('top'),
    below = annotations('bottom');
  const size = Math.min(52, (width - 64) / extent);
  const halfHeight = fraction ? 1.55 * size : 0.8 * size;
  const centerY = above.height + halfHeight + 22;
  const height = Math.ceil(centerY + halfHeight + below.height + 22);
  const x = (width - size * extent) / 2;
  const text = (content: string, cx: number, y: number, anchor: string, scale = 1) => {
    if (content)
      marks.push(
        `<text x="${cx}" y="${y}" text-anchor="${anchor}" font-size="${size * scale}" fill="${INK}">${e(content)}</text>`,
      );
  };
  if (fraction) {
    const start = x + (em(left) + gap) * size;
    const end = start + bar * size;
    text(left, start - gap * size, centerY + 0.34 * size, 'end');
    if (grouped) text('(', start - 0.24 * size, centerY + 0.42 * size, 'end', 1.8);
    text(fraction.numerator, (start + end) / 2, centerY - 0.42 * size, 'middle');
    marks.push(
      `<line x1="${start}" y1="${centerY}" x2="${end}" y2="${centerY}" stroke="${INK}" stroke-width="${Math.max(1, size / 20)}"/>`,
    );
    text(fraction.denominator, (start + end) / 2, centerY + 1.15 * size, 'middle');
    if (grouped) text(')', end + 0.24 * size, centerY + 0.42 * size, 'start', 1.8);
    const resultX = end + gap * size;
    if (right.startsWith('≈')) {
      const value = right.slice(1).trimStart();
      marks.push(approximation(resultX, centerY - size / 6, size, INK, value));
      text(value, resultX + size, centerY + 0.34 * size, 'start');
    } else text(right, resultX, centerY + 0.34 * size, 'start');
  } else text(left, width / 2, centerY + 0.34 * size, 'middle');

  for (const [row, sign] of [
    [above, -1],
    [below, 1],
  ] as const) {
    const y = centerY + sign * halfHeight;
    for (const [i, { lines, size: box, center }] of row.labels.entries()) {
      const tx = row.lefts[i]! + box / 2;
      marks.push(
        `<path d="M${center} ${y} L${tx} ${y + sign * 44}" stroke="${MUTED}" stroke-width="1.5"/><circle cx="${center}" cy="${y}" r="4" fill="${INK}"/>`,
      );
      const baseline = sign < 0 ? y - 56 - (lines.length - 1) * 28 : y + 70;
      for (const [j, line] of lines.entries())
        marks.push(
          `<text x="${tx}" y="${baseline + 28 * j}" text-anchor="middle" font-size="22" fill="${SOFT}">${e(line)}</text>`,
        );
    }
  }
  return plate(marks, width, height);
}

function renderTable(figure: Extract<Figure, { kind: 'table' }>): {
  svg: string;
  width: number;
  height: number;
} {
  const padX = 18;
  const rows = [figure.columns.map((col) => col.label), ...figure.rows.map((row) => row.cells)];
  const layout = (width: number) => {
    const tableW = width - padX * 2;
    const colW = tableW / figure.columns.length;
    const measured = rows.map((cells, index) => {
      const size = index === 0 ? 20 : 22;
      const lines = cells.map((cell) =>
        typeof cell === 'string' ? wrapLabel(cell, size, colW - 24) : [],
      );
      const rowH = 28 + 29 * Math.max(1, ...lines.map((parts) => parts.length));
      return { size, lines, rowH, cells };
    });
    return { width, tableW, colW, measured, height: measured.reduce((h, row) => h + row.rowH, 24) };
  };
  // Give dense tables more horizontal room before rasterising at 1200px wide.
  let table = layout(Math.max(640, figure.columns.length * 196));
  while (table.height * 1200 > table.width * 5200 && table.width < 2000)
    table = layout(Math.ceil(table.width * 1.15));
  const { width, tableW, colW, measured } = table;
  const marks: string[] = [];
  let yTop = 12;
  measured.forEach(({ cells, size, lines, rowH }, index) => {
    const header = index === 0;
    const yMid = yTop + rowH / 2;
    if (header || index % 2 === 0)
      marks.push(
        `<rect x="${padX}" y="${yTop}" width="${tableW}" height="${rowH}" fill="${header ? INK : INSET}"/>`,
      );
    cells.forEach((cell, cIdx) => {
      const right = figure.columns[cIdx]!.align === 'right';
      const cellLeft = Math.round(padX + cIdx * colW + 11);
      const cellRight = Math.round(padX + (cIdx + 1) * colW - 11);
      if (typeof cell === 'string') {
        const parts = lines[cIdx]!;
        parts.forEach((line, i) =>
          marks.push(
            `<text x="${right ? cellRight : cellLeft}" y="${yMid + size * 0.34 + (i - (parts.length - 1) / 2) * 29}" text-anchor="${right ? 'end' : 'start'}" font-size="${size}" font-weight="${header || cIdx === 0 ? '600' : '400'}" fill="${header ? FIELD : cIdx === 0 ? INK : SOFT}">${e(line)}</text>`,
          ),
        );
      } else if ('sparkline' in cell) {
        const vals = cell.sparkline;
        const min = Math.min(...vals);
        const max = Math.max(...vals);
        const span = max - min || 1;
        const sw = Math.min(140, colW - 24);
        const sh = 24;
        const sx0 = right ? cellRight - sw : cellLeft;
        const sy0 = yMid - sh / 2;
        const pts = vals.map((v, i) => [
          Math.round(sx0 + (i / (vals.length - 1)) * sw),
          Math.round(sy0 + sh - ((v - min) / span) * sh),
        ]);
        const d = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
        const last = pts[pts.length - 1]!;
        marks.push(
          `<path d="${d}" fill="none" stroke="${INK}" stroke-width="3"/>`,
          `<circle cx="${last[0]}" cy="${last[1]}" r="3.5" fill="${INK}"/>`,
        );
      } else if ('score' in cell) {
        const maxDots = cell.max;
        const gap = Math.min(18, (cellRight - cellLeft - 12) / Math.max(1, maxDots - 1));
        const startX = right ? cellRight - (maxDots - 1) * gap - 6 : cellLeft + 6;
        for (let d = 0; d < maxDots; d++) {
          const filled = d < cell.score;
          marks.push(
            `<circle cx="${startX + d * gap}" cy="${yMid}" r="${Math.min(5.5, gap * 0.34)}" fill="${filled ? INK : FIELD}" stroke="${INK}" stroke-width="1.5"/>`,
          );
        }
      }
    });
    yTop += rowH;
  });
  marks.push(`<path d="M${padX} ${yTop}h${tableW}" stroke="${INK}" stroke-width="2"/>`);
  // A short rotated table still has to fit the portrait raster height limit.
  const height = figure.wide
    ? Math.max(yTop + 12, Math.ceil((width * 1200) / 5200) - 44)
    : yTop + 12;
  const offset = (height - yTop - 12) / 2;
  return plate([`<g transform="translate(0 ${offset})">`, ...marks, '</g>'], width, height);
}

export function renderFigureSvg(figure: Exclude<Figure, { kind: 'image' }>): string {
  let svg: string;
  if (figure.kind === 'mermaid') {
    try {
      svg = render(figure.source, { limit: 6000, maxEdges: 48 }).svg;
    } catch {
      throw new PalimError(
        'INVALID_DIAGRAM',
        `Figure ${figure.id} could not render. Simplify or correct its Mermaid source.`,
      );
    }
    const view = /viewBox="([^"]+)"/.exec(svg)?.[1]?.split(/\s+/).map(Number);
    invariant(
      view && (view[2] ?? 0) <= 1600 && (view[3] ?? 0) <= 2400,
      'FIGURE_TOO_DENSE',
      `Figure ${figure.id} is too large for comfortable reading. Split it into smaller views.`,
    );
  } else if (figure.kind === 'bars') {
    const max = Math.max(...figure.data.map((point) => point.value)) || 1;
    const marks: string[] = [];
    let y = 38;
    for (const line of wrapLabel(figure.unit, 26, 512)) {
      marks.push(
        `<text x="24" y="${y}" font-size="26" font-weight="600" fill="${SOFT}">${e(line)}</text>`,
      );
      y += 32;
    }
    marks.push(`<path d="M24 ${y - 11}h512" stroke="${LINE}" stroke-width="2"/>`);
    y += 30;
    for (const point of figure.data) {
      const exact = String(point.value);
      const rounded = exact.length > 12;
      const value = rounded ? point.value.toPrecision(4) : exact;
      const valueWidth = labelWidth(value, 30) + (rounded ? 32 : 0);
      const labelLines = wrapLabel(point.label, 30, 512);
      for (const line of labelLines) {
        marks.push(
          `<text x="24" y="${y}" text-anchor="start" font-weight="600" fill="${INK}">${e(line)}</text>`,
        );
        y += 36;
      }
      const ownLine = valueWidth > 152;
      const valueY = ownLine ? y : y + 1;
      const barY = ownLine ? y + 14 : y - 19;
      const width = Math.round((point.value / max) * 340);
      if (rounded) marks.push(approximation(536 - valueWidth, valueY - 15, 30, SOFT, value));
      marks.push(
        `<text x="536" y="${valueY}" text-anchor="end" font-weight="600" fill="${SOFT}">${e(value)}</text>`,
        `<rect x="24" y="${barY}" width="340" height="18" rx="4" fill="${LINE}"/><rect x="24" y="${barY}" width="${width}" height="18" rx="4" fill="${INK}"><title>${e(point.label)}: ${e(exact)} ${e(figure.unit)}</title></rect>`,
      );
      y = barY + 68;
    }
    y -= 23;
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="560" height="${y}" viewBox="0 0 560 ${y}" font-family="${e(PALIM_FONTS.reading)}" font-size="30"><rect width="560" height="${y}" fill="${PALIM_PALETTE.field}"/>${marks.join('')}</svg>`;
  } else {
    const rendered =
      figure.kind === 'plot'
        ? renderPlot(figure)
        : figure.kind === 'graph'
          ? renderGraph(figure)
          : figure.kind === 'trace'
            ? renderTrace(figure)
            : figure.kind === 'anatomy'
              ? renderAnatomy(figure)
              : figure.kind === 'equation'
                ? renderEquation(figure)
                : renderTable(figure);
    if (figure.wide) {
      const inner = rendered.svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
      svg = wrapWideSvg(inner, rendered.width, rendered.height);
    } else {
      svg = rendered.svg;
    }
  }
  return staticSvg(svg);
}

// The Palim mark: two offset monochrome folio planes on a 20 by 22 grid.
// This is the sole drawing; favicon, lockup, share card, plugin tile and cover mark all derive from it.
type MarkPart = 'front' | 'back';
export const PALIM_MARK_GRID = { columns: 20, rows: 22 } as const;

type MarkPalette = Readonly<Record<MarkPart, string>>;
export const PALIM_MARK_COLOUR: MarkPalette = {
  front: PALIM_PALETTE.ink,
  back: PALIM_PALETTE.ink,
};
export function palimMark(x: number, y: number, scale: number, palette: MarkPalette): string {
  return `<g transform="translate(${x} ${y}) scale(${scale})"><path d="M8.6 1.6c0-.9.9-1.5 1.7-1.1l6.4 2.7c.6.3 1 .9 1 1.6v12.1c0 .9-.9 1.5-1.7 1.1l-2.3-1V7.6c0-1.4-.8-2.6-2.1-3.1L8.6 3.2V1.6Z" fill="${palette.back}"/><path d="M2.2 5.4c0-.9.9-1.5 1.7-1.1l6.4 2.7c.6.3 1 .9 1 1.6v11.8c0 .9-.9 1.5-1.7 1.1l-6.4-2.7c-.6-.3-1-.9-1-1.6V5.4Z" fill="${palette.front}"/></g>`;
}

// Characters the fonts embedded in src/reading-fonts.ts can draw (their combined cmaps).
// The rasterizer silently skips anything else, so the caller warns instead of shipping a
// cover that looks finished but has lost its title. Regenerate this when those fonts change.
const COVER_GLYPHS =
  /^[\u{0}\u{d}\u{20}-\u{7e}\u{a0}-\u{113}\u{116}-\u{12b}\u{12e}-\u{131}\u{134}-\u{137}\u{139}-\u{13e}\u{141}-\u{148}\u{14a}-\u{14d}\u{150}-\u{17e}\u{192}\u{1a0}-\u{1a1}\u{1af}-\u{1b0}\u{218}-\u{21b}\u{2c6}-\u{2c7}\u{2d8}-\u{2dd}\u{1e80}-\u{1e85}\u{1e9e}\u{1ea0}-\u{1ef9}\u{2011}\u{2013}-\u{2014}\u{2018}-\u{201a}\u{201c}-\u{2022}\u{2026}\u{2030}\u{2039}-\u{203a}\u{2044}\u{2060}\u{20a3}\u{20a9}-\u{20ac}\u{20ae}\u{20b1}\u{20b4}\u{20b9}-\u{20ba}\u{20bd}\u{2122}\u{2190}-\u{2193}\u{2212}\u{2215}\u{221e}\u{2260}\u{2264}-\u{2265}]*$/u;
export const coverCanDraw = (...text: (string | undefined)[]) =>
  text.every((part) => !part || COVER_GLYPHS.test(part));

export function coverSvg(
  title: string,
  subtitle: string | undefined,
  creator: string | undefined,
  look: 'plain' | number = 0,
): string {
  const balance = (
    text: string,
    maximum: number,
    width: number,
    height: number,
    leading: number,
    minimum = maximum / 2,
    measure = labelWidth,
  ) => {
    if (!text.trim()) return { lines: [], size: 0, step: 0 };
    const words = text.trim().split(/\s+/);
    let size = maximum;
    let lines = wrapLabel(text, size, width, measure);
    // Try a smaller setting before splitting a long word or shrinking a tall stack.
    while (
      size > minimum &&
      (lines.length * size * leading > height || words.some((word) => measure(word, size) > width))
    ) {
      size = Math.floor(size * 0.95);
      lines = wrapLabel(text, size, width, measure);
    }
    const widestWord = Math.max(...words.map((word) => measure(word, size)));
    if (words.length === 1 && widestWord > width) {
      // Unbroken identifiers have no word boundaries. Maximise the type size
      // across row counts, distributing the remainder one cluster per row.
      const clusters = Array.from(
        new Intl.Segmenter('en').segment(words[0]!),
        (part) => part.segment,
      );
      let largest = 0;
      for (let rows = 1; rows <= clusters.length; rows++) {
        const vertical = height / (rows * leading);
        if (vertical <= largest) break;
        const candidate = Array.from({ length: rows }, (_, i) =>
          clusters
            .slice(
              Math.ceil((i * clusters.length) / rows),
              Math.ceil(((i + 1) * clusters.length) / rows),
            )
            .join(''),
        );
        const columns = Math.max(...candidate.map((line) => Array.from(line).length));
        const fitted = Math.min(size, vertical, width / (1.05 * columns));
        if (fitted > largest) {
          largest = fitted;
          lines = candidate;
        }
      }
      return { lines, size: largest, step: largest * leading };
    }
    if (lines.length > 1 && widestWord <= width) {
      // Choose all breaks together. Among minimum-line layouts minimise the
      // sum of squared spare widths (equivalent to minimum width variance).
      // Metadata is at most 240 characters. One bounded suffix pass per word.
      const widths = words.map((word) => measure(word, size));
      const space = measure(' ', size);
      const best = Array.from({ length: words.length + 1 }, () => ({
        count: Infinity,
        cost: Infinity,
        end: 0,
      }));
      best[words.length] = { count: 0, cost: 0, end: words.length };
      for (let i = words.length - 1; i >= 0; i--) {
        let used = 0;
        for (let j = i; j < words.length; j++) {
          used += widths[j]! + (j === i ? 0 : space);
          if (used > width) break;
          const tail = best[j + 1]!;
          const count = tail.count + 1;
          const cost = tail.cost + (width - used) ** 2;
          const current = best[i]!;
          if (count < current.count || (count === current.count && cost <= current.cost))
            best[i] = { count, cost, end: j + 1 };
        }
      }
      lines = [];
      for (let i = 0; i < words.length; i = best[i]!.end)
        lines.push(words.slice(i, best[i]!.end).join(' '));
    }
    // Broken identifiers cannot count on normal word spacing or kerning.
    if (widestWord > width)
      size = Math.min(size, width / Math.max(...lines.map((line) => Array.from(line).length)));
    size = Math.min(size, height / (lines.length * leading));
    return { lines, size, step: size * leading };
  };
  const {
    lines: titleLines,
    size: titleSize,
    step: titleStep,
  } = balance(title, 184, 1008, 640, 1.04, 72, titleWidth);
  const {
    lines: subtitleLines,
    size: subtitleSize,
    step: subtitleStep,
  } = balance(subtitle ?? '', 48, 880, 320, 1.34);
  const {
    lines: authorLines,
    size: authorSize,
    step: authorStep,
  } = balance(creator ?? '', 40, 880, 215, 1.38);
  const subtitleGap = Math.max(48, titleSize * 0.36);
  // The title hangs from the top margin so it stays legible as a shelf thumbnail.
  const titleFirst = 112 + titleSize * 0.8;
  const titleBottom = titleFirst + (titleLines.length - 1) * titleStep;
  const subtitleFirst = titleBottom + subtitleGap + subtitleSize;
  const subtitleBottom = subtitleLines.length
    ? subtitleFirst + (subtitleLines.length - 1) * subtitleStep
    : titleBottom;
  const authorFirst = subtitleBottom + 44 + authorSize;
  const lettering = authorLines.length
    ? authorFirst + (authorLines.length - 1) * authorStep
    : subtitleBottom;
  const tracking = titleSize * COVER_TRACKING;
  const text = (
    lines: string[],
    first: number,
    step: number,
    size: number,
    weight: number,
    fill: string,
    spacing = '',
  ) =>
    lines
      .map(
        (line, i) =>
          `<text x="96" y="${first + i * step}" font-family="${e(PALIM_FONTS.reading)}" font-weight="${weight}" font-size="${size}"${spacing} fill="${fill}">${e(line)}</text>`,
      )
      .join('');
  const plain = look === 'plain';
  const ink = plain ? PALIM_PALETTE.ink : PALIM_PALETTE.coverInk;
  const soft = plain ? PALIM_PALETTE.inkSoft : PALIM_PALETTE.coverSoft;
  // A plain cover is white, so a thin edge keeps its shape on a white library page.
  const ground = plain
    ? `<rect width="1200" height="1600" fill="${PALIM_PALETTE.field}"/><rect x="2" y="2" width="1196" height="1596" fill="none" stroke="#bdbdc0" stroke-width="4"/>`
    : `<rect width="1200" height="1600" fill="${PALIM_PALETTE.cover}"/><path d="${coverArt(title, lettering + 40, look)}" fill="${ink}" shape-rendering="crispEdges"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1600" viewBox="0 0 1200 1600">${ground}${text(titleLines, titleFirst, titleStep, titleSize, 600, ink, ` letter-spacing="-${tracking}"`)}${text(subtitleLines, subtitleFirst, subtitleStep, subtitleSize, 400, soft)}${text(authorLines, authorFirst, authorStep, authorSize, 600, ink)}</svg>`;
}
