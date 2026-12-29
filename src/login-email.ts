import { BAYER } from '../public/cover-art.js';
import { PALIM_PALETTE } from './book-styles.js';

/** Light on three hills, from 0 to 1 across and down. */
function hillside(x: number, y: number) {
  let light = 0;
  for (const [base, height, width, start, near] of [
    [0.3, 0.13, 6, 0.4, 0.35],
    [0.54, 0.1, 8.8, 2.2, 0.8],
    [0.76, 0.09, 6.9, 4.6, 1.5],
  ] as const) {
    const at = x * width + start + 1.1 * near;
    const crest = base - height * (Math.sin(at) + 0.4 * Math.sin(at * 2.3));
    if (y > crest) light = Math.max(0.02, 0.8 - (y - crest) * 2.8);
  }
  return light;
}

// The hills in table cells. Mail apps block remote images, so nothing here is one,
// and the message loads nothing that could report it was opened.
const COLUMNS = 80;
const ROWS = 22;
const hills = Array.from({ length: ROWS }, (_, y) => {
  let row = '';
  for (let x = 0; x < COLUMNS; ) {
    const lit = (column: number) =>
      hillside((column + 0.5) / COLUMNS, 0.04 + (y / ROWS) * 0.72) > BAYER[y % 8]![column % 8]!;
    const on = lit(x);
    let end = x + 1;
    while (end < COLUMNS && lit(end) === on) end++;
    row += `<td colspan="${end - x}"${on ? ' bgcolor="#ffffff"' : ''}></td>`;
    x = end;
  }
  return `<tr height="6">${row}</tr>`;
}).join('');

const { cover, coverInk, coverSoft } = PALIM_PALETTE;
const font = '-apple-system,BlinkMacSystemFont,Segoe UI,Helvetica,Arial,sans-serif';

/** The sign-in message. The code comes first in both parts, so it shows in notifications. */
export function loginEmail(code: string) {
  return {
    subject: 'Your Palim sign-in code',
    text: `${code}\n\nEnter this code in Palim within five minutes. If you did not request it, ignore this email.`,
    html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><title>Your Palim sign-in code</title></head><body style="margin:0;padding:24px 12px"><table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" bgcolor="${cover}" style="max-width:480px;background:${cover};font-family:${font}"><tr><td style="padding:36px 36px 12px"><p style="margin:0;color:${coverInk};font-size:52px;font-weight:600;line-height:1;letter-spacing:4px;white-space:nowrap">${code}</p><p style="margin:20px 0 0;color:${coverInk};font-size:17px;line-height:1.5">Enter this code in Palim within five minutes.</p><p style="margin:8px 0 0;color:${coverSoft};font-size:14px;line-height:1.5">If you did not request it, ignore this email. Palim will never ask you to send this code to anyone.</p></td></tr><tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed;font-size:0;line-height:0"><tr height="0">${'<td></td>'.repeat(COLUMNS)}</tr>${hills}</table></td></tr></table></body></html>`,
  };
}
