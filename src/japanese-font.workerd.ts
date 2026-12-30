import { env } from 'cloudflare:workers';
import type { Env } from './types.js';

export async function loadJapaneseFont(): Promise<Uint8Array> {
  const response = await (env as unknown as Env).ASSETS.fetch(
    'https://assets.invalid/fonts/ZenKakuGothicNew-Medium.ttf',
  );
  if (!response.ok) throw new Error(`The Japanese font answered ${response.status}.`);
  return new Uint8Array(await response.arrayBuffer());
}
