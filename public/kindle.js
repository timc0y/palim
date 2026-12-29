import { enableCopy } from './copy.js';
import { coverSketch } from './cover-sketch.js';

const mcpAddress = document.getElementById('mcp-address');
const mcpLabel = document.getElementById('mcp-label');
const pluginHost = document.querySelector('.plugin-host');
if (mcpAddress) mcpAddress.textContent = new URL('/mcp', location.href).href;
if (mcpLabel) mcpLabel.textContent = 'MCP address';
if (pluginHost) pluginHost.hidden = location.origin === 'https://palim.pages.dev';

for (const button of document.querySelectorAll('button[data-copy]')) {
  const group = button.closest('[data-copy-group]');
  enableCopy(
    button,
    group.querySelector('[data-copy-source]'),
    group.querySelector('.line__feedback'),
  );
  button.hidden = false;
}

// The page arrives with a finished cover image. The live one takes over at the first change.
const title = document.getElementById('try-title');
const plain = document.getElementById('try-plain');
const shuffle = document.getElementById('try-shuffle');
const holder = document.getElementById('try-cover');
const cover = holder.querySelector('.cover-sketch');
const sketch = coverSketch(cover);
let turn = 0;
function change(now) {
  if (cover.hidden) {
    cover.hidden = false;
    holder.querySelector('img').hidden = true;
    sketch.show({ title: title.defaultValue });
  }
  shuffle.hidden = plain.checked;
  const book = { title: title.value.trim(), turn, plain: plain.checked };
  if (now) sketch.show(book);
  else sketch.type(book);
}
title.addEventListener('input', () => change(false));
plain.addEventListener('change', () => change(true));
shuffle.addEventListener('click', () => {
  turn = (turn % 99) + 1;
  change(true);
});
// A browser can restore what was typed before the page was left.
if (title.value !== title.defaultValue || plain.checked) change(true);

// Studio picks this up in the same tab. It never goes into a URL or to the server.
document.getElementById('try-make').addEventListener('click', () => {
  const book = { title: title.value.trim(), plain: plain.checked, drawing: turn };
  try {
    if (book.title) sessionStorage.setItem('palim-cover', JSON.stringify(book));
    else sessionStorage.removeItem('palim-cover');
  } catch {
    // Without storage Studio opens blank.
  }
});
