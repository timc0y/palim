import { BAYER } from './cover-art.js';

const CELL = 4;
/** @param {number} n */
const ease = (n) => {
  const t = Math.max(0, Math.min(1, n));
  return t * t * (3 - 2 * t);
};

/**
 * A sun on the horizon, in the dots the covers are drawn with. It marks a place where a book
 * could start. The canvas has one pixel per dot, in its own text colour.
 * @param {HTMLCanvasElement} canvas
 * @param {{ follow?: Element, at?: number }} [options] `follow` moves the sun with a pointer over
 *   that element. `at` is where it rests, from 0 to 1 across.
 */
export function horizon(canvas, { follow, at = 0.7 } = {}) {
  const paint = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const now = { x: at, rise: 0 };
  const goal = { ...now };
  let frame = 0;

  function draw() {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    const width = Math.ceil(clientWidth / CELL);
    const height = Math.ceil(clientHeight / CELL);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const picture = paint.createImageData(width, height);
    const [red, green, blue] = getComputedStyle(canvas)
      .color.match(/[\d.]+/g)
      .map(Number);
    const radius = height * 0.72;
    const foot = height * (1.08 - now.rise * 0.22);
    for (let row = 0, i = 0; row < height; row++) {
      const down = row / height;
      for (let column = 0; column < width; column++, i += 4) {
        const distance = Math.hypot(column - now.x * width, foot - row) / radius;
        const light =
          distance < 1
            ? 0.97 - 0.86 * ease((down - 0.42) * 1.5)
            : 0.36 * ease(1.7 - distance * 0.62) * ease(down * 1.5);
        if (light > BAYER[row % 8][column % 8]) picture.data.set([red, green, blue, 255], i);
      }
    }
    paint.putImageData(picture, 0, 0);
  }
  function step() {
    frame = 0;
    const x = goal.x - now.x;
    const rise = goal.rise - now.rise;
    const near = still.matches || (Math.abs(x) < 0.001 && Math.abs(rise) < 0.005);
    now.x = near ? goal.x : now.x + x * 0.14;
    now.rise = near ? goal.rise : now.rise + rise * 0.14;
    draw();
    if (!near) frame = requestAnimationFrame(step);
  }
  const move = () => (frame ||= requestAnimationFrame(step));

  new ResizeObserver(draw).observe(canvas);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw);
  if (follow) {
    follow.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse' || still.matches) return;
      const { left, width } = canvas.getBoundingClientRect();
      goal.x = (event.clientX - left) / width;
      move();
    });
    follow.addEventListener('pointerleave', () => {
      goal.x = at;
      move();
    });
  }
  return {
    /** Bring the sun up, or let it settle. @param {boolean} up */
    rise(up) {
      goal.rise = up ? 1 : 0;
      move();
    },
  };
}
