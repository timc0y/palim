// Cover artwork, drawn the way old printers made grey: black and white dots only.
// The title chooses the drawing, so a book keeps its cover and different titles look different.
// The Worker draws finished covers with this file and Studio draws the live sketch.

const COVER_CELL = 10;
const WIDTH = 1200;
const HEIGHT = 1600;

// An 8 by 8 ordered-dither threshold map.
export const BAYER = [0, 1, 2, 3, 4, 5, 6, 7].map((y) =>
  [0, 1, 2, 3, 4, 5, 6, 7].map((x) => {
    let value = 0;
    for (let bit = 0; bit < 3; bit++) {
      const a = (x >> bit) & 1;
      const b = (y >> bit) & 1;
      value |= ((a ^ b) << (5 - 2 * bit)) | (b << (4 - 2 * bit));
    }
    return (value + 0.5) / 64;
  }),
);

const JAPANESE = /[\u3040-\u30ff\u3400-\u9fff]/;
const CLINGS = /^[\u3041-\u309fー]+$/;
const CLOSES = /^[、。，．・：；！？）」』】〉》〕〜～ー…]+$/;
const OPENS = /[（「『【〈《〔]$/;
const PHRASE = 8;

/**
 * The places a line may break. Most writing breaks at its spaces. Japanese has none, so it breaks
 * between phrases: particles stay with their word, and brackets and stops with what they mark.
 * @param {string} text
 * @returns {{ word: string, gap: '' | ' ' }[]} each word, and what separates it from the last
 */
export function lineWords(text) {
  return text
    .trim()
    .split(/\s+/u)
    .flatMap((run, i) =>
      (JAPANESE.test(run) ? phrases(run) : [run]).map((word, j) => ({
        word,
        gap: i && !j ? ' ' : '',
      })),
    );
}

/** @param {string} run */
function phrases(run) {
  /** @type {string[]} */
  const found = [];
  for (const { segment } of new Intl.Segmenter('ja', { granularity: 'word' }).segment(run)) {
    const last = found.at(-1);
    const joins =
      last &&
      (CLOSES.test(segment) ||
        OPENS.test(last) ||
        (CLINGS.test(segment) &&
          !CLOSES.test(last.slice(-1)) &&
          last.length + segment.length <= PHRASE));
    if (joins) found[found.length - 1] += segment;
    else found.push(segment);
  }
  return found;
}

/** @param {string} text */
function randomFrom(text) {
  let state = 2166136261;
  for (const ch of text.trim().toLowerCase()) {
    state = Math.imul(state ^ (ch.codePointAt(0) ?? 0), 16777619);
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** @param {number} n */
const fraction = (n) => n - Math.floor(n);
/** @param {number} n */
const ease = (n) => {
  const t = Math.max(0, Math.min(1, n));
  return t * t * (3 - 2 * t);
};

// Each drawing returns light from 0 to 1. x runs across the cover and y down it, in widths.
/** @type {((random: () => number) => (x: number, y: number) => number)[]} */
const DRAWINGS = [
  // Pages fanned from a corner.
  (random) => {
    const side = random() < 0.5 ? -0.12 : 1.12;
    const foot = 1.36 + random() * 0.12;
    const pages = 9 + Math.floor(random() * 9);
    const curl = 0.5 + random() * 0.9;
    return (x, y) => {
      const dx = Math.abs(x - side);
      const dy = foot - y;
      const reach = Math.hypot(dx, dy);
      const page = fraction(((Math.atan2(dy, dx) + reach * curl) * pages) / Math.PI);
      return page ** 1.7 * ease((1.12 - reach) * 5);
    };
  },
  // A ball lit from one side.
  (random) => {
    const cx = 0.38 + random() * 0.4;
    const cy = 0.98 + random() * 0.14;
    const radius = 0.36 + random() * 0.14;
    const angle = random() < 0.5 ? -0.5 - random() * 0.5 : -2.1 - random() * 0.5;
    return (x, y) => {
      const dx = (x - cx) / radius;
      const dy = (y - cy) / radius;
      const distance = Math.hypot(dx, dy);
      if (distance > 1) return 0.16 * ease(1 - (distance - 1) * 1.1);
      const depth = Math.sqrt(1 - distance * distance);
      return 0.03 + 0.95 * Math.max(0, dx * Math.cos(angle) + dy * Math.sin(angle) + depth * 0.62);
    };
  },
  // Rings spreading from a point.
  (random) => {
    const cx = 0.15 + random() * 0.7;
    const cy = 1.05 + random() * 0.3;
    const rings = 7 + random() * 7;
    const squash = 1 + random() * 1.4;
    return (x, y) => {
      const distance = Math.hypot(x - cx, (y - cy) * squash);
      return fraction(1 - distance * rings) ** 1.6 * ease(1.25 - distance * 0.9);
    };
  },
  // Hills behind hills.
  (random) => {
    const hills = Array.from({ length: 5 }, (_, i) => ({
      base: 0.74 + i * 0.13,
      height: 0.05 + random() * 0.07,
      width: 2.2 + random() * 3.4,
      shift: random() * 7,
    }));
    return (x, y) => {
      let light = 0;
      for (const { base, height, width, shift } of hills) {
        const crest =
          base - height * (Math.sin(x * width + shift) + 0.4 * Math.sin(x * width * 2.3 + shift));
        if (y > crest) light = Math.max(0.02, 0.95 - (y - crest) * 5.2);
      }
      return light;
    };
  },
  // Folded cloth.
  (random) => {
    const folds = 4 + random() * 5;
    const lean = (random() - 0.5) * 1.6;
    const sway = 0.03 + random() * 0.07;
    const wave = 3 + random() * 4;
    const shift = random() * 6;
    return (x, y) => {
      const fold = fraction((x + lean * y + sway * Math.sin(y * wave + shift)) * folds);
      return (fold < 0.82 ? fold / 0.82 : (1 - fold) / 0.18) ** 1.8 * ease((y - 0.55) * 2);
    };
  },
  // Doorways within doorways.
  (random) => {
    const cx = 0.3 + random() * 0.4;
    const arches = 6 + random() * 6;
    const spring = 0.9 + random() * 0.16;
    const drift = (random() - 0.5) * 0.5;
    return (x, y) => {
      const middle = cx + drift * (y - spring);
      const distance = y < spring ? Math.hypot(x - middle, y - spring) : Math.abs(x - middle);
      return fraction(1 - distance * arches) ** 1.5 * ease(1.2 - distance * 1.5);
    };
  },
];

/**
 * Lit dots as one SVG path. `light` is asked for a value from 0 to 1 at each dot's centre.
 * @param {number} width
 * @param {number} height
 * @param {number} cell
 * @param {(x: number, y: number) => number} light
 */
function dots(width, height, cell, light) {
  const columns = Math.ceil(width / cell);
  let path = '';
  for (let row = 0; row < height / cell; row++) {
    const thresholds = BAYER[row % 8] ?? [];
    const y = row * cell;
    for (let column = 0, start = -1; column <= columns; column++) {
      const lit =
        column < columns &&
        light((column + 0.5) * cell, y + cell / 2) > (thresholds[column % 8] ?? 1);
      if (lit && start < 0) start = column;
      if (!lit && start >= 0) {
        path += `M${start * cell} ${y}h${(column - start) * cell}v${cell}H${start * cell}z`;
        start = -1;
      }
    }
  }
  return path;
}

/**
 * @param {string} title
 * @param {typeof DRAWINGS} drawings
 * @param {number} [turn] Another drawing for the same title. Each turn moves to the next kind.
 */
function drawingFor(title, drawings, turn = 0) {
  const kind = Math.floor(randomFrom(title)() * drawings.length);
  const random = randomFrom(turn ? `${title.trim()} ${turn}` : title);
  random();
  const drawing = drawings[(kind + turn) % drawings.length];
  return drawing ? drawing(random) : () => 0;
}

/**
 * The white dots of a cover in 1200 by 1600 units.
 * @param {string} title
 * @param {number} top Where the lettering ends. Nothing is drawn above it.
 * @param {number} [turn] Another drawing for the same title.
 * @param {number} [cell] The size of a dot. Small covers read better with fewer, larger ones.
 */
export function coverArt(title, top, turn = 0, cell = COVER_CELL) {
  if (top > HEIGHT - 260) return '';
  const light = drawingFor(title, DRAWINGS, turn);
  return dots(WIDTH, HEIGHT, cell, (x, y) =>
    y < top ? 0 : ease((y - top) / 260) * light(x / WIDTH, y / WIDTH),
  );
}

// Chapter openers are wide and low: a horizon above the chapter title, white on black like a cover.
// Here y runs from 0 at the top of the strip to 1 on the horizon, and the value is light.
export const OPENER = { width: 1200, height: 300 };
const STRETCH = OPENER.width / OPENER.height;
/** @type {typeof DRAWINGS} */
const OPENERS = [
  // Rings rising over the horizon.
  (random) => {
    const cx = 0.2 + random() * 0.6;
    const rings = 5 + random() * 3;
    return (x, y) => {
      const distance = Math.hypot((x - cx) * STRETCH, 1.04 - y);
      return fraction(1 - distance * rings) ** 1.7 * ease(1.5 - distance * 1.05);
    };
  },
  // Hills.
  (random) => {
    const hills = [0.3, 0.52, 0.74].map((base) => ({
      base,
      height: 0.1 + random() * 0.12,
      width: 5 + random() * 6,
      shift: random() * 7,
    }));
    return (x, y) => {
      let ink = 0;
      for (const { base, height, width, shift } of hills) {
        const crest =
          base - height * (Math.sin(x * width + shift) + 0.4 * Math.sin(x * width * 2.3 + shift));
        if (y > crest) ink = Math.max(0.01, 0.85 - (y - crest) * 2.1);
      }
      return ink;
    };
  },
  // The sun coming up, its light falling away to both sides.
  (random) => {
    const cx = 0.22 + random() * 0.56;
    const radius = 0.66 + random() * 0.16;
    return (x, y) => {
      const distance = Math.hypot((x - cx) * STRETCH, 1.02 - y) / radius;
      if (distance < 1) return 0.95 - 0.8 * ease((y - 0.3) * 1.35);
      return 0.34 * ease(1.75 - distance * 0.75) * ease(y * 1.3);
    };
  },
  // Pages fanned open from the spine.
  (random) => {
    const cx = 0.25 + random() * 0.5;
    const pages = 11 + Math.floor(random() * 8);
    const curl = 0.25 + random() * 0.4;
    return (x, y) => {
      const dx = (x - cx) * STRETCH;
      const reach = Math.hypot(dx, 1.05 - y);
      const angle = Math.atan2(1.05 - y, Math.abs(dx)) + reach * curl;
      return fraction((angle * pages) / Math.PI) ** 1.8 * ease((1.12 - reach * 0.62) * 2.2);
    };
  },
  // Water.
  (random) => {
    const swell = 6 + random() * 6;
    const shift = random() * 6;
    const lines = 4 + random() * 2;
    return (x, y) => {
      const height = y + 0.09 * Math.sin(x * swell + shift) + 0.04 * Math.sin(x * swell * 2.7);
      return fraction(height * lines) ** 1.7 * ease(y * 1.5) * (0.55 + 0.45 * Math.sin(x * 3.1));
    };
  },
];

/**
 * One turn per chapter, so no kind of drawing comes back until all the others have been used.
 * @param {string[]} titles
 */
export function openerTurns(titles) {
  /** @type {number[]} */
  const kinds = [];
  return titles.map((title) => {
    const first = Math.floor(randomFrom(title)() * OPENERS.length);
    let turn = 0;
    while (kinds.slice(1 - OPENERS.length).includes((first + turn) % OPENERS.length)) turn++;
    kinds.push((first + turn) % OPENERS.length);
    return turn;
  });
}

/**
 * The white dots of a chapter opener.
 * @param {string} title
 * @param {number} [turn] Another drawing for the same title.
 */
export function openerArt(title, turn = 0) {
  const light = drawingFor(title, OPENERS, turn);
  return dots(OPENER.width, OPENER.height, 6, (x, y) => {
    const down = y / OPENER.height;
    return ease(down * 3.2) * light(x / OPENER.width, down);
  });
}
