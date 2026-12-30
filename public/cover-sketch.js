import { BAYER, coverArt, lineWords } from './cover-art.js';

const STEPS = 8;
// A Japanese letter is about as wide as this many Latin ones.
const letters = (text) =>
  text.length + (text.match(/[\u3000-\u30ff\u3400-\u9fff]/g)?.length ?? 0) * 0.65;
const mask = (step) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" shape-rendering="crispEdges"><path d="${BAYER.flatMap(
      (row, y) => row.map((at, x) => (at < step / STEPS ? `M${x} ${y}h1v1h-1z` : '')),
    ).join('')}"/></svg>`,
  )}") 0 0 / 16px 16px`;

/**
 * A live cover. The browser sets the lettering and the art starts beneath it.
 *
 * The lettering follows every keystroke. The drawing belongs to the whole title, so it holds
 * still while someone types and changes once they pause.
 * @param {HTMLElement} cover
 * @param {{ dot?: number }} [options] The size of a dot in screen pixels. Without it, the drawing
 *   matches the finished cover.
 */
export function coverSketch(cover, { dot } = {}) {
  const heading = cover.querySelector('.sketch-title');
  const byline = cover.querySelector('.sketch-author');
  const art = cover.querySelector('svg');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let book = { title: '' };
  let drawn = '';
  let turn = 0;
  let pause = 0;
  let frame = 0;

  function letter() {
    const { title, author = '', plain = false } = book;
    const words = lineWords(title);
    // The browser may break only where the finished cover would.
    heading.textContent = words
      .map(({ word, gap }, i) => (i && !gap ? '\u200b' : gap) + word)
      .join('');
    heading.lang = /[\u3040-\u30ff]/.test(title) ? 'ja' : '';
    byline.textContent = author;
    cover.classList.toggle('is-plain', plain);
    // Approximate the generated cover: fill the width, then shrink for long words and titles.
    const longest = Math.max(5, ...words.map(({ word }) => letters(word)));
    const size = Math.min(15.3, 138 / longest, 78 / Math.sqrt(Math.max(1, letters(title))));
    heading.style.fontSize = `${size}cqi`;
    const { top, width, height } = cover.getBoundingClientRect();
    if (!height || plain) return;
    const last = author ? byline : heading;
    const end = ((last.getBoundingClientRect().bottom - top) / height) * 1600;
    art.firstElementChild.setAttribute(
      'd',
      coverArt(drawn || 'Palim', end + 40, turn, dot && (dot * 1200) / width),
    );
  }
  // Only the drawing changes, dot by dot. The lettering never blinks.
  function dissolve() {
    cancelAnimationFrame(frame);
    art.style.mask = '';
    if (still.matches) return;
    let start = 0;
    const next = (now) => {
      start ||= now;
      const step = Math.floor((now - start) / 40) + 2;
      art.style.mask = step < STEPS ? mask(step) : '';
      if (step < STEPS) frame = requestAnimationFrame(next);
    };
    art.style.mask = mask(1);
    frame = requestAnimationFrame(next);
  }
  /** Show a book as it stands. @param {typeof book & { turn?: number }} value */
  function show(value) {
    clearTimeout(pause);
    book = value;
    const changed = drawn && value.title && (drawn !== value.title || turn !== (value.turn ?? 0));
    drawn = value.title;
    turn = value.turn ?? 0;
    letter();
    if (changed && !value.plain) dissolve();
  }
  /** Follow typing. @param {typeof book & { turn?: number }} value */
  function type(value) {
    clearTimeout(pause);
    book = value;
    letter();
    pause = setTimeout(() => show(value), 350);
  }
  // Lettering is sized to the cover, so a new width needs the art cut again.
  new ResizeObserver(letter).observe(cover);
  return { show, type };
}
