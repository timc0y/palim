import { enableCopy } from './copy.js';
import { tryCover } from './cover-try.js';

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

tryCover();
