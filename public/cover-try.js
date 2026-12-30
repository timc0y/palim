import { coverSketch } from './cover-sketch.js';

const HANDOVER = 'palim-cover';

/** The book someone was trying on another page, if there is one. */
export function triedCover() {
  try {
    const book = JSON.parse(sessionStorage.getItem(HANDOVER));
    return typeof book?.title === 'string' ? book : null;
  } catch {
    return null;
  }
}

/**
 * The title box and its live cover, on the homepage and the cover page.
 *
 * The page arrives with a finished cover image. The live one takes over at the first change.
 * Links marked data-carry take the book along in this tab. It never goes into a URL or to the server.
 * @param {{ carried?: ReturnType<typeof triedCover>, changed?: (book: { title: string }) => void }} [options]
 */
export function tryCover({ carried = null, changed = () => {} } = {}) {
  const title = document.getElementById('try-title');
  const author = document.getElementById('try-author');
  const plain = document.getElementById('try-plain');
  const shuffle = document.getElementById('try-shuffle');
  const holder = document.getElementById('try-cover');
  const cover = holder.querySelector('.cover-sketch');
  const sketch = coverSketch(cover);
  let turn = 0;
  const book = () => ({
    title: title.value.trim(),
    author: author?.value.trim() ?? '',
    plain: plain.checked,
    turn,
  });
  function change(now) {
    if (cover.hidden) {
      cover.hidden = false;
      holder.querySelector('img').hidden = true;
      sketch.show({ title: title.defaultValue });
    }
    shuffle.hidden = plain.checked;
    if (now) sketch.show(book());
    else sketch.type(book());
    changed(book());
  }
  for (const field of [title, author]) field?.addEventListener('input', () => change(false));
  plain.addEventListener('change', () => change(true));
  shuffle.addEventListener('click', () => {
    turn = (turn % 99) + 1;
    change(true);
  });
  if (carried) {
    title.value = carried.title.slice(0, title.maxLength);
    if (author && typeof carried.author === 'string')
      author.value = carried.author.slice(0, author.maxLength);
    plain.checked = carried.plain === true;
    if (Number.isInteger(carried.drawing)) turn = Math.min(99, Math.max(0, carried.drawing));
  }
  const restore = () => {
    if (title.value !== title.defaultValue || author?.value || plain.checked || turn) change(true);
  };
  restore();
  // Going back restores what was chosen here, but only after this script has run.
  addEventListener('pageshow', restore);

  for (const link of document.querySelectorAll('[data-carry]'))
    link.addEventListener('click', () => {
      const { turn: drawing, ...rest } = book();
      try {
        if (rest.title) sessionStorage.setItem(HANDOVER, JSON.stringify({ ...rest, drawing }));
        else sessionStorage.removeItem(HANDOVER);
      } catch {
        // Without storage the next page opens blank.
      }
    });
  return {
    cover,
    book,
    /** Finish any pending drawing, so the cover shows exactly what was typed. */
    settle: () => change(true),
  };
}
