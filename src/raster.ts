import { Resvg } from '@cf-wasm/resvg';
import { loadJapaneseFont } from '#japanese-font';
import { readingFonts } from './reading-fonts.js';
import { invariant } from './errors.js';

// Amazon's E016 guidance excludes SVG from reflowable documents. Only generated,
// validated local artwork reaches this renderer; uploaded originals bypass it.
const WIDTH = 1200;
const HEIGHT = 5200;

// Characters the fonts embedded in src/reading-fonts.ts can draw (their combined cmaps).
// Regenerate this when those fonts change.
const MANROPE =
  /^[\u{d}\u{20}-\u{7e}\u{a0}-\u{113}\u{116}-\u{12b}\u{12e}-\u{131}\u{134}-\u{137}\u{139}-\u{13e}\u{141}-\u{148}\u{14a}-\u{14d}\u{150}-\u{17e}\u{192}\u{1a0}-\u{1a1}\u{1af}-\u{1b0}\u{218}-\u{21b}\u{259}\u{2c6}-\u{2c7}\u{2d8}-\u{2dd}\u{374}-\u{375}\u{37e}\u{384}-\u{38a}\u{38c}\u{38e}-\u{3a1}\u{3a3}-\u{3ce}\u{400}-\u{45f}\u{490}-\u{491}\u{4ae}-\u{4af}\u{4ba}-\u{4bb}\u{4e8}-\u{4e9}\u{1e80}-\u{1e85}\u{1e9e}\u{1ea0}-\u{1ef9}\u{2011}\u{2013}-\u{2014}\u{2018}-\u{201a}\u{201c}-\u{2022}\u{2026}\u{2030}\u{2039}-\u{203a}\u{2044}\u{2060}\u{2070}\u{2074}-\u{2079}\u{2080}-\u{2089}\u{20a3}\u{20a9}-\u{20ac}\u{20ae}\u{20b1}\u{20b4}\u{20b9}-\u{20ba}\u{20bd}\u{20bf}\u{2116}\u{2122}\u{2190}-\u{2193}\u{21b5}\u{2202}\u{2205}\u{220f}\u{2211}-\u{2212}\u{2215}\u{221a}\u{221e}\u{222b}\u{2248}\u{2260}\u{2264}-\u{2265}\u{25ca}\u{e001}-\u{e003}\u{e007}-\u{e009}\u{fb01}-\u{fb02}]$/u;
const JAPANESE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/;
let japaneseFont: Uint8Array | undefined;

// The Japanese font is 2 MB, so it is fetched once, by the first drawing that needs it.
const fontsFor = async (text: string) =>
  JAPANESE.test(text)
    ? [...readingFonts, (japaneseFont ??= await loadJapaneseFont())]
    : readingFonts;

// Characters the fonts lack but draw as a twin. Japanese keyboards type the first two.
const TWINS: Record<string, string> = {
  '～': '〜',
  '―': '—',
  '∆': 'Δ',
  '′': '’',
  '″': '”',
  '⇒': '→',
  // The narrow spaces French puts inside numbers.
  '\u202f': '\u00a0',
  '\u2009': '\u00a0',
};
const drawable = (text: string) => text.replace(/[～―∆′″⇒\u202f\u2009]/g, (ch) => TWINS[ch]!);

/** Characters with no shape here. The rasterizer skips them silently, so callers ask first. */
export async function undrawable(text: string): Promise<string[]> {
  const rest = Array.from(new Set(drawable(text))).filter((ch) => !MANROPE.test(ch));
  if (!rest.length) return [];
  const font = (await fontsFor(rest.join('')))[readingFonts.length];
  return rest.filter((ch) => !font || !hasGlyph(font, ch.codePointAt(0)!));
}

// Looks a character up in the font's own format 4 table, which covers every one it has.
function hasGlyph(font: Uint8Array, code: number): boolean {
  const view = new DataView(font.buffer, font.byteOffset, font.byteLength);
  let entry = 12;
  while (view.getUint32(entry) !== 0x636d6170) entry += 16; // 'cmap'
  const cmap = view.getUint32(entry + 8);
  const table = cmap + view.getUint32(cmap + 8);
  const span = view.getUint16(table + 6);
  for (let end = table + 14; end < table + 14 + span; end += 2) {
    if (view.getUint16(end) < code) continue;
    const start = view.getUint16(end + span + 2);
    if (start > code) return false;
    const delta = view.getUint16(end + span * 2 + 2);
    const at = end + span * 3 + 2;
    const offset = view.getUint16(at);
    const glyph = offset ? view.getUint16(at + offset + (code - start) * 2) : code + delta;
    return (glyph & 0xffff) !== 0;
  }
  return false;
}

export async function rasterize(
  svg: string,
  background: string | undefined = '#ffffff',
): Promise<Uint8Array> {
  svg = drawable(svg);
  const fonts = await fontsFor(svg);
  let image = await drawing(svg, background, WIDTH, fonts);
  // A long, narrow figure keeps its shape and gives up width, so its pixels stay bounded.
  const height = (image.height * WIDTH) / image.width;
  if (height > HEIGHT) {
    image.free();
    image = await drawing(svg, background, Math.floor((WIDTH * HEIGHT) / height), fonts);
  }
  try {
    invariant(
      image.width <= WIDTH && image.height <= HEIGHT,
      'FIGURE_TOO_DENSE',
      'Split this figure into smaller views.',
    );
    const rendered = image.render();
    try {
      return rendered.asPng();
    } finally {
      rendered.free();
    }
  } finally {
    image.free();
  }
}
function drawing(
  svg: string,
  background: string | undefined,
  width: number,
  fontBuffers: Uint8Array[],
) {
  return Resvg.async(svg, {
    fitTo: { mode: 'width', value: width },
    background,
    font: {
      fontBuffers,
      defaultFontFamily: 'Manrope',
      serifFamily: 'Manrope',
      sansSerifFamily: 'Manrope',
      monospaceFamily: 'Manrope',
    },
  });
}
