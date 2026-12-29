import type { Asset } from './figures.js';
import { PalimError } from './errors.js';

/** The type and pixel size of a PNG or JPEG, read from its own header. */
export function imageInfo(bytes: Uint8Array) {
  let width = 0,
    height = 0,
    type: Asset['type'];
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length >= 24 && [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b)) {
    type = 'image/png';
    width = v.getUint32(16);
    height = v.getUint32(20);
  } else if (bytes[0] === 255 && bytes[1] === 216) {
    type = 'image/jpeg';
    let p = 2;
    while (p + 4 < bytes.length) {
      if (bytes[p] !== 255) break;
      const marker = bytes[p + 1]!;
      if (marker === 217 || marker === 218) break;
      const size = v.getUint16(p + 2);
      if (size < 2 || p + 2 + size > bytes.length) break;
      if ([192, 193, 194].includes(marker) && size >= 8) {
        height = v.getUint16(p + 5);
        width = v.getUint16(p + 7);
        break;
      }
      p += 2 + size;
    }
  } else throw new PalimError('IMAGE_FORMAT', 'Use a PNG or JPEG image.');
  return { type, width, height };
}
