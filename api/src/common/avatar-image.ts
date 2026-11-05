// A personal avatar, made safe to show to colleagues: decoded and RE-ENCODED on the server, never stored as uploaded.
import sharp from 'sharp';
import { parseSmallImageDataUrl } from './small-image';

/** What every avatar becomes: a 256 × 256 square — the size the browser already prepares (web/src/lib/square-image.ts). */
export const AVATAR_SIZE = 256;
/** Refused before decoding beyond this many pixels: a tiny compressed file can claim a huge canvas (decompression bomb). */
const MAX_INPUT_PIXELS = 4096 * 4096;

/** The re-encoding itself, for any avatar (a member's or an employee's). Throws on anything that does not decode. */
export function reencodeImage(source: Buffer): Promise<Buffer> {
  return sharp(source, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' })
    .rotate() // honour the camera's orientation before dropping its metadata
    .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: 'cover', position: 'centre' })
    .webp({ quality: 80 })
    .toBuffer();
}

export type AvatarResult = { ok: true; dataUrl: string; bytes: number } | { ok: false; error: string };

/**
 * The photo is shown to the members of every organisation its owner belongs to, so it is not trusted as sent: after the usual
 * checks (PNG / JPEG / WebP, real signature, 100 KB — small-image.ts), it is fully DECODED and re-encoded as a fresh 256 × 256
 * WebP. Whatever was appended to or hidden in the file (a polyglot that is "a PNG" by its first bytes and something else after
 * them, metadata such as GPS coordinates) does not survive; a file that does not decode as the image it claims to be is refused.
 */
export async function reencodeAvatar(input: unknown): Promise<AvatarResult> {
  const parsed = parseSmallImageDataUrl(input);
  if (!parsed.ok) return parsed;
  const source = Buffer.from(parsed.dataUrl.slice(parsed.dataUrl.indexOf(',') + 1), 'base64');
  try {
    const out = await reencodeImage(source);
    return { ok: true, dataUrl: `data:image/webp;base64,${out.toString('base64')}`, bytes: out.length };
  } catch {
    return { ok: false, error: 'Cette image est illisible ou abîmée : choisissez-en une autre.' };
  }
}
