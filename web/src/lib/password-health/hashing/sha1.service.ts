import type { Sha1Hex } from './hashing.types';
import { sha1Fallback } from './sha1-fallback';

/**
 * SHA-1 of the UTF-8 encoding of `value`, as UPPERCASE hexadecimal, computed locally with Web Crypto (or, where the browser does not offer it
 * because the page is not a secure context, with an in-page implementation of the same function).
 * Nothing is persisted, logged or sent anywhere. (SHA-1 is used ONLY because the Pwned Passwords range API is indexed by it;
 * it is not used for any security decision about Humely itself.)
 */
export async function sha1Hex(value: string): Promise<Sha1Hex> {
  const bytes = new TextEncoder().encode(value);
  const subtle = globalThis.crypto?.subtle;
  const digest = subtle ? new Uint8Array(await subtle.digest('SHA-1', bytes)) : sha1Fallback(bytes);
  let hex = '';
  for (const byte of digest) hex += byte.toString(16).padStart(2, '0');
  return hex.toUpperCase();
}
