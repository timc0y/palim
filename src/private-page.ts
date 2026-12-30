import { escapeXml } from './xml.js';

// Callers supply HTML with dynamic values escaped at the point of interpolation.
export function privatePage(title: string, body: string, style: '' | 'file-recovery' = '') {
  const heading = escapeXml(title);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>${heading} · Palim</title>
  <meta name="robots" content="noindex, nofollow"/>
  <meta name="theme-color" content="#131314" media="(prefers-color-scheme: dark)"/>
  <meta name="theme-color" content="#ffffff"/>
  <link rel="icon" href="/favicon.ico" sizes="32x32"/>
  <link rel="icon" href="/mark.svg" type="image/svg+xml"/>
  <link rel="apple-touch-icon" href="/apple-touch-icon.png"/>
  <link rel="stylesheet" href="/style.css"/>
</head>
<body>
  <a class="skip-link" href="#main-content">Skip to content</a>
  <header class="wrap nav">
    <a class="wordmark" href="/" aria-label="Palim home"><img src="/icons/folio.svg" width="20" height="22" alt=""/>Palim</a>
  </header>
  <main id="main-content" class="consent${style ? ' ' + style : ''}" tabindex="-1">
    <h1>${heading}</h1>
    ${body}
  </main>
  <footer class="site-footer"><p class="legal">Amazon, Kindle and Send to Kindle are trademarks of Amazon.com, Inc. or its affiliates. Palim is independent and not endorsed by Amazon.</p></footer>
</body>
</html>`;
}
