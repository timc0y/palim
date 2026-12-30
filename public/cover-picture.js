const WIDTH = 1200;
const HEIGHT = 1600;

/** Lines of text as the browser set them. @param {HTMLElement} element */
function linesOf(element) {
  const node = element.firstChild;
  /** @type {{ text: string, left: number, top: number }[]} */
  const lines = [];
  if (!node) return lines;
  const range = document.createRange();
  for (const { segment, index } of new Intl.Segmenter().segment(node.textContent)) {
    range.setStart(node, index);
    range.setEnd(node, index + segment.length);
    const box = range.getBoundingClientRect();
    if (!box.width) continue;
    const line = lines.at(-1);
    if (line && Math.abs(line.top - box.top) < box.height / 2) {
      line.text += segment;
      line.left = Math.min(line.left, box.left);
    } else lines.push({ text: segment, left: box.left, top: box.top });
  }
  return lines;
}

/**
 * A live cover as a picture the size of a real one. It copies the cover on screen, line for line.
 * @param {HTMLElement} cover
 * @returns {Promise<Blob>}
 */
export async function coverPicture(cover) {
  await document.fonts.ready;
  const frame = cover.getBoundingClientRect();
  const scale = WIDTH / frame.width;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  const { backgroundColor, color } = getComputedStyle(cover);
  context.fillStyle = backgroundColor;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = color;
  if (cover.classList.contains('is-plain')) {
    context.strokeStyle = '#bdbdc0';
    context.lineWidth = 4;
    context.strokeRect(2, 2, WIDTH - 4, HEIGHT - 4);
  } else context.fill(new Path2D(cover.querySelector('svg path').getAttribute('d')));
  for (const element of cover.querySelectorAll('.sketch-title, .sketch-author')) {
    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    context.save();
    context.beginPath();
    context.rect(
      (box.left - frame.left) * scale,
      (box.top - frame.top) * scale,
      box.width * scale,
      box.height * scale,
    );
    context.clip();
    context.font = `${style.fontWeight} ${parseFloat(style.fontSize) * scale}px ${style.fontFamily}`;
    context.letterSpacing = `${(parseFloat(style.letterSpacing) || 0) * scale}px`;
    context.direction = style.direction;
    context.textAlign = 'left';
    for (const { text, left, top } of linesOf(element))
      context.fillText(
        text.trimEnd(),
        (left - frame.left) * scale,
        (top - frame.top) * scale + context.measureText(text).fontBoundingBoxAscent,
      );
    context.restore();
  }
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No picture'))), 'image/png'),
  );
}
