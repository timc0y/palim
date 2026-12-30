import { invariant, PalimError } from './errors.js';

const NONCE = 12;
const utf8 = new TextEncoder();

/**
 * Private storage that only ever holds ciphertext. Each object has its own AES-256-GCM key, derived
 * from FILE_KEY and the object's name, so a file moved or altered in storage will not open.
 */
export class Vault {
  constructor(
    private readonly bucket: R2Bucket,
    private readonly secret: string,
  ) {}
  private async key(name: string) {
    invariant(this.secret?.length >= 32, 'STORAGE_UNAVAILABLE', 'File storage is not configured.');
    const root = await crypto.subtle.importKey('raw', utf8.encode(this.secret), 'HKDF', false, [
      'deriveKey',
    ]);
    return crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: utf8.encode(name) },
      root,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
  }
  private async seal(
    name: string,
    bytes: Uint8Array<ArrayBuffer>,
  ): Promise<Uint8Array<ArrayBuffer>> {
    const iv = crypto.getRandomValues(new Uint8Array(NONCE));
    const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await this.key(name), bytes);
    const sealed = new Uint8Array(NONCE + body.byteLength);
    sealed.set(iv);
    sealed.set(new Uint8Array(body), NONCE);
    return sealed;
  }
  private async open(name: string, sealed: Uint8Array<ArrayBuffer>) {
    const iv = sealed.subarray(0, NONCE);
    const key = await this.key(name);
    try {
      const body = sealed.subarray(NONCE);
      return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, body));
    } catch {
      throw new PalimError('FILE_DAMAGED', 'This stored file can’t be opened. Add it again.', 500);
    }
  }
  async put(name: string, value: Uint8Array | string): Promise<void> {
    const bytes = typeof value === 'string' ? utf8.encode(value) : new Uint8Array(value);
    await this.bucket.put(name, await this.seal(name, bytes));
  }
  async get(name: string) {
    const object = await this.bucket.get(name);
    return object && this.open(name, new Uint8Array(await object.arrayBuffer()));
  }
  async delete(names: string[]): Promise<void> {
    for (let at = 0; at < names.length; at += 100)
      await this.bucket.delete(names.slice(at, at + 100));
  }
  /** A file's own name says what someone is reading, so the database holds it sealed too. */
  async sealName(name: string, filename: string): Promise<string> {
    const sealed = await this.seal(`${name}.name`, utf8.encode(filename));
    return btoa(String.fromCharCode(...sealed));
  }
  async openName(name: string, sealed: string): Promise<string> {
    const bytes = Uint8Array.from(atob(sealed), (c) => c.charCodeAt(0));
    return new TextDecoder().decode(await this.open(`${name}.name`, bytes));
  }
}
