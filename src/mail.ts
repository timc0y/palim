import { invariant } from './errors.js';
import { LIMITS } from './schema.js';
import { sha256 } from './bytes.js';
export interface EmailPayload {
  from: { email: string; name: string };
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments: { content: Uint8Array; filename: string; type: string; disposition: 'attachment' }[];
  headers: Record<string, string>;
}
export interface EmailBinding {
  send(message: EmailPayload): Promise<{ messageId: string }>;
}
export function safeFilename(value: string, type: string): string {
  const ext = type === 'application/pdf' ? '.pdf' : '.epub';
  const stem = value
    .normalize('NFC')
    .replace(/\.(epub|pdf)$/i, '')
    .replace(/(?<=[\p{L}\p{N}])['’](?=\p{L})/gu, '’')
    .replace(/[^\p{L}\p{M}\p{N}._ ’(),&!+-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\p{M}._]+/u, '');
  const letters = Array.from(stem);
  const short = letters.slice(0, 100).join('');
  // Shorten at a word where there is one.
  const cut = letters.length > 100 ? short.replace(/(?<=.{60}) [^ ]*$/u, '') : short;
  return (cut.replace(/[\s,&(]+$/, '') || 'reading') + ext;
}
export function messageBudget(bytes: number): number {
  const encoded = 4 * Math.ceil(bytes / 3);
  return encoded + 2 * Math.ceil(encoded / 76) + 32 * 1024;
}
export function canEmail(bytes: number): boolean {
  return messageBudget(bytes) <= LIMITS.message;
}
export const MAX_EMAIL_DOCUMENT_BYTES = (() => {
  let low = 0,
    high = LIMITS.upload;
  while (low < high) {
    const middle = Math.floor((low + high + 1) / 2);
    if (canEmail(middle)) low = middle;
    else high = middle - 1;
  }
  return low;
})();
export async function prepareEmail(input: {
  bytes: Uint8Array;
  expectedHash: string;
  type: string;
  filename: string;
  from: string;
  to: string;
  receiptId: string;
}): Promise<EmailPayload> {
  invariant(
    (await sha256(input.bytes)) === input.expectedHash,
    'INTEGRITY_ERROR',
    'The stored file has changed since you added it, so it wasn’t sent. Add it again.',
  );
  invariant(
    canEmail(input.bytes.length),
    'EMAIL_TOO_LARGE',
    'This file is too large to email. Download it and use Amazon’s Send to Kindle page.',
  );
  invariant(
    /^[^\s<>\r\n]+@[^\s<>\r\n]+$/.test(input.from) &&
      /^[a-z0-9._+-]+@(?:kindle\.com|free\.kindle\.com)$/.test(input.to),
    'INVALID_ADDRESS',
    'This Kindle address can’t be used.',
  );
  const filename = safeFilename(input.filename, input.type);
  return {
    from: { email: input.from, name: 'Palim' },
    to: input.to,
    // Email logs keep subjects, so the title travels only in the attachment.
    subject: 'Your reading from Palim',
    text: 'Your file from Palim is attached.',
    attachments: [
      // The binding accepts binary content. A Base64 string can become literal
      // attachment text; leave MIME transfer encoding to the email service.
      {
        content: new Uint8Array(input.bytes),
        filename,
        type: input.type,
        disposition: 'attachment',
      },
    ],
    headers: { 'X-Palim-Receipt': input.receiptId },
  } satisfies EmailMessageBuilder;
}
export const maskAddress = (address: string) => {
  const at = address.indexOf('@');
  return at < 1 ? address : `${address.slice(0, Math.min(2, at))}…${address.slice(at)}`;
};
