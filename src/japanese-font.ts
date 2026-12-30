import { readFile } from 'node:fs/promises';

// Node reads the same file the Worker serves. package.json picks the right module for each.
export const loadJapaneseFont = async (): Promise<Uint8Array> =>
  new Uint8Array(
    await readFile(new URL('../public/fonts/ZenKakuGothicNew-Medium.ttf', import.meta.url)),
  );
