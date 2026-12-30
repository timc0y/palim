import { enableCopy, resetCopy } from './copy.js';
import { coverSketch } from './cover-sketch.js';
import { tryCover } from './cover-try.js';
import { horizon } from './horizon.js';
import { IDEAS, askFor } from './ideas.js';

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

// Choosing a book shows the words that would ask for it.
const covers = document.getElementById('idea-covers');
const prompt = document.getElementById('chat-prompt');
for (const idea of IDEAS.filter(({ cover }) => cover)) {
  const choice = covers.querySelector('template').content.firstElementChild.cloneNode(true);
  const input = choice.querySelector('input');
  input.setAttribute('aria-label', idea.cover);
  input.checked = askFor(idea) === prompt.textContent.trim();
  input.addEventListener('change', () => {
    resetCopy();
    prompt.textContent = askFor(idea);
    choice.scrollIntoView({ block: 'nearest', inline: 'center' });
  });
  covers.append(choice);
  coverSketch(choice.querySelector('.cover-sketch'), { dot: 3 }).show({
    title: idea.cover,
    plain: idea.plain,
    turn: idea.drawing,
  });
}
covers.hidden = false;

const finale = document.getElementById('finale');
horizon(finale.querySelector('canvas'), { follow: finale });

tryCover();
