import { readFileSync } from 'node:fs';

// Minimal JSONC reader for wrangler.jsonc files: wrangler accepts // comments and
// trailing commas, which strict JSON.parse rejects. No block comments or other
// extensions. String literals are scanned character by character, so '//' or a
// trailing-comma pattern inside a JSON string value is never rewritten.

function scanString(text, start) {
  // Returns the end index (exclusive) of the string literal opening at start.
  let i = start + 1;
  while (i < text.length && text[i] !== '"') i += text[i] === '\\' ? 2 : 1;
  return Math.min(i + 1, text.length);
}

function stripLineComments(text) {
  let out = '';
  let i = 0;
  while (i < text.length) {
    if (text[i] === '"') {
      const end = scanString(text, i);
      out += text.slice(i, end);
      i = end;
    } else if (text[i] === '/' && text[i + 1] === '/') {
      const newline = text.indexOf('\n', i);
      i = newline === -1 ? text.length : newline;
    } else {
      out += text[i];
      i += 1;
    }
  }
  return out;
}

function stripTrailingCommas(text) {
  let out = '';
  let i = 0;
  while (i < text.length) {
    if (text[i] === '"') {
      const end = scanString(text, i);
      out += text.slice(i, end);
      i = end;
    } else if (text[i] === ',') {
      let next = i + 1;
      while (next < text.length && ' \t\r\n'.includes(text[next])) next += 1;
      if (text[next] !== '}' && text[next] !== ']') out += ',';
      i += 1;
    } else {
      out += text[i];
      i += 1;
    }
  }
  return out;
}

export function readWranglerConfig(path = 'wrangler.jsonc') {
  const text = readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  return JSON.parse(stripTrailingCommas(stripLineComments(text)));
}
