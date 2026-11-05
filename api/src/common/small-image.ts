// Pure module (Jest-testable): validation of a small raster image uploaded as a data URL — an organisation logo, a
// personal avatar, or anything else this small (see the byte cap below). Only raster formats are accepted — SVG is
// refused outright (it can carry script and external references).

export const MAX_SMALL_IMAGE_BYTES = 100 * 1024;
export const MAX_SMALL_IMAGE_DATA_URL_LENGTH = 150_000;

const MIME_TO_MAGIC: Record<string, (b: Buffer) => boolean> = {
  'image/png': (b) => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/jpeg': (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/webp': (b) => b.length > 12 && b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP',
};

export type SmallImageResult = { ok: true; dataUrl: string; mime: string; bytes: number } | { ok: false; error: string };

/** Accepts `data:image/(png|jpeg|webp);base64,…` whose decoded bytes really are that format and stay under the size cap. */
export function parseSmallImageDataUrl(input: unknown): SmallImageResult {
  if (typeof input !== 'string' || input.length === 0) return { ok: false, error: 'Aucune image fournie.' };
  if (input.length > MAX_SMALL_IMAGE_DATA_URL_LENGTH) return { ok: false, error: 'Image trop volumineuse (100 Ko maximum).' };
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(input);
  if (!match) return { ok: false, error: 'Format non pris en charge : utilisez une image PNG, JPEG ou WebP.' };
  const [, mime, payload] = match;
  const bytes = Buffer.from(payload, 'base64');
  if (bytes.length === 0 || bytes.length > MAX_SMALL_IMAGE_BYTES) return { ok: false, error: 'Image trop volumineuse (100 Ko maximum).' };
  if (!MIME_TO_MAGIC[mime](bytes)) return { ok: false, error: 'Le contenu du fichier ne correspond pas à son format.' };
  return { ok: true, dataUrl: input, mime, bytes: bytes.length };
}
