import { DOMParser } from '@xmldom/xmldom';
import { PalimError } from './errors.js';
import { LIMITS } from './schema.js';
export const escapeXml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
export const unescapeXml = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&(?:apos|#39);/g, "'")
    .replace(/&amp;/g, '&');
export function parseXml(source: string) {
  if (source.length > LIMITS.xml || /<!DOCTYPE|<!ENTITY/i.test(source))
    throw new PalimError('UNSAFE_XML', 'Unsupported or oversized XML metadata.');
  const errors: string[] = [];
  const doc = new DOMParser({
    errorHandler: {
      warning: (s) => errors.push(s),
      error: (s) => errors.push(s),
      fatalError: (s) => errors.push(s),
    },
  }).parseFromString(source, 'application/xml');
  if (errors.length || !doc.documentElement)
    throw new PalimError('INVALID_XML', 'The document has malformed XML metadata.');
  return doc;
}
// Markdown character references such as &#12; can name characters XML does not allow.
const FORBIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g;
export function xhtml(title: string, language: string, body: string, rtl: boolean): string {
  return `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${escapeXml(language)}" xml:lang="${escapeXml(language)}"${rtl ? ' dir="rtl"' : ''}><head><title>${escapeXml(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body>${body}</body></html>`.replace(
    FORBIDDEN,
    '',
  );
}
