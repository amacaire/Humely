import type { Sha1Hex } from './hashing.types';

/**
 * SHA-1 of the UTF-8 encoding of `value`, as UPPERCASE hexadecimal, computed locally with Web Crypto.
 * Nothing is persisted, logged or sent anywhere. (SHA-1 is used ONLY because the Pwned Passwords range API is indexed by it;
 * it is not used for any security decision about Humely itself.)
 */
export async function sha1Hex(value: string): Promise<Sha1Hex> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('WEB_CRYPTO_UNAVAILABLE');
  const digest = await subtle.digest('SHA-1', new TextEncoder().encode(value));
  let hex = '';
  for (const byte of new Uint8Array(digest)) hex += byte.toString(16).padStart(2, '0');
  return hex.toUpperCase();
}
