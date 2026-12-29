import { Resvg } from '@cf-wasm/resvg';
import { readingFonts } from './reading-fonts.js';
import { invariant } from './errors.js';

// Amazon's E016 guidance excludes SVG from reflowable documents. Only generated,
// validated local artwork reaches this renderer; uploaded originals bypass it.
const WIDTH = 1200;
const HEIGHT = 5200;
export async function rasterize(
  svg: string,
  background: string | undefined = '#ffffff',
): Promise<Uint8Array> {
  let image = await drawing(svg, background, WIDTH);
  // A long, narrow figure keeps its shape and gives up width, so its pixels stay bounded.
  const height = (image.height * WIDTH) / image.width;
  if (height > HEIGHT) {
    image.free();
    image = await drawing(svg, background, Math.floor((WIDTH * HEIGHT) / height));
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
function drawing(svg: string, background: string | undefined, width: number) {
  return Resvg.async(svg, {
    fitTo: { mode: 'width', value: width },
    background,
    font: {
      fontBuffers: readingFonts,
      defaultFontFamily: 'Manrope',
      serifFamily: 'Manrope',
      sansSerifFamily: 'Manrope',
      monospaceFamily: 'Manrope',
    },
  });
}
