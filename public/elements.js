import { coverArt } from './cover-art.js';

// Small pieces of the page that Studio's views share. None of them know about the account.

export const $ = (id) => document.getElementById(id);
export function clearFieldFeedback(field, feedbackId) {
  field.removeAttribute('aria-invalid');
  const descriptions = field.getAttribute('aria-describedby')?.split(/\s+/);
  if (descriptions?.includes(feedbackId)) {
    const help = descriptions.filter((id) => id !== feedbackId).join(' ');
    if (help) field.setAttribute('aria-describedby', help);
    else field.removeAttribute('aria-describedby');
  }
}

export function fileSize(bytes) {
  if (bytes < 1024) return `${bytes} ${bytes === 1 ? 'byte' : 'bytes'}`;
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MiB`
    : `${(bytes / 1024).toFixed(1)} KiB`;
}

let expiryTimer;
let nextExpiry = Infinity;
function scheduleExpiry(timestamp) {
  if (timestamp >= nextExpiry) return;
  clearTimeout(expiryTimer);
  nextExpiry = timestamp;
  expiryTimer = setTimeout(
    () => {
      nextExpiry = Infinity;
      for (const time of document.querySelectorAll('time[data-expiry]')) {
        const expires = Date.parse(time.dateTime);
        if (expires <= Date.now()) time.textContent = 'Expired ' + time.dataset.expiry;
        else scheduleExpiry(expires);
      }
    },
    Math.max(0, timestamp - Date.now()),
  );
}

export function expiryTime(value, detailed = false) {
  const date = new Date(value);
  const time = document.createElement('time');
  time.dateTime = date.toISOString();
  time.title = date.toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'long' });
  const year = detailed || date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined;
  time.dataset.expiry = date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year,
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: detailed ? 'short' : undefined,
  });
  const expired = date.getTime() <= Date.now();
  time.textContent = (expired ? 'Expired ' : 'Expires ') + time.dataset.expiry;
  if (!expired) scheduleExpiry(date.getTime());
  return time;
}

export function link(label, href, filename) {
  const a = document.createElement('a');
  a.textContent = label;
  a.href = href;
  a.rel = 'noopener noreferrer';
  if (filename) a.setAttribute('aria-label', `${label} ${filename}`);
  return a;
}

export function newTabLink(label, href, filename) {
  const a = link(label, href, filename);
  a.target = '_blank';
  a.setAttribute('aria-label', `${a.getAttribute('aria-label') || label} (opens in a new tab)`);
  return a;
}

export function renderAddress(element, address) {
  const domainStart = address.lastIndexOf('@');
  if (domainStart < 0) element.textContent = address;
  else
    element.replaceChildren(
      address.slice(0, domainStart),
      document.createElement('wbr'),
      address.slice(domainStart),
    );
}

export function renderFilename(element, name) {
  const extension = name.match(/\.(?:pdf|epub)(?: \(Copy \d+ of \d+\))?$/i)?.[0];
  if (!extension) {
    element.textContent = name;
    return;
  }
  const suffix = document.createElement('bdi');
  suffix.dir = 'ltr';
  suffix.textContent = extension;
  const filename = document.createElement('span');
  filename.append(name.slice(0, -extension.length), suffix);
  element.replaceChildren(filename);
}

export function documentFormat(artifact) {
  return artifact.mimeType === 'application/pdf' ? 'PDF' : 'EPUB';
}

// A generated book shows its real cover; an original shows only its format, because Palim never opens it.
export function fileCover(artifact) {
  if (artifact.coverUrl) {
    const cover = document.createElement('img');
    cover.className = 'file-cover';
    cover.alt = '';
    cover.width = 1200;
    cover.height = 1600;
    cover.decoding = 'async';
    cover.classList.add('is-loading');
    cover.addEventListener('load', () => cover.classList.remove('is-loading'));
    cover.addEventListener('error', () =>
      cover.replaceWith(plainCover(artifact.filename, documentFormat(artifact))),
    );
    cover.src = artifact.coverUrl;
    return cover;
  }
  return plainCover(artifact.filename, documentFormat(artifact));
}
export function plainCover(filename, format) {
  const cover = document.createElement('span');
  cover.className = 'file-cover file-cover--plain';
  cover.setAttribute('aria-hidden', 'true');
  cover.textContent = cover.dataset.format = format;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 1200 1600');
  const art = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  art.setAttribute('d', coverArt(filename, 700));
  svg.append(art);
  cover.append(svg);
  return cover;
}
/** A finished cover, loaded while the button still says it is working. Never waits long. */
export async function readyCover(artifact) {
  const cover = fileCover(artifact);
  if (cover.decode)
    return Promise.race([
      cover.decode().then(
        () => cover,
        () => plainCover(artifact.filename, documentFormat(artifact)),
      ),
      new Promise((resolve) => setTimeout(resolve, 1500, cover)),
    ]);
  return cover;
}
