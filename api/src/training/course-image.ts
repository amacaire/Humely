// Pure module (Jest-testable): validation of an image uploaded from the Course Studio (a slide
// image or a course's cover image). Same magic-byte discipline as common/small-image.ts — the
// client-supplied mimetype/filename is never trusted, only the file's own bytes decide its real
// format — but sized for real files (course images) rather than a small inline logo.

export const MAX_COURSE_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const FORMATS: { mime: string; ext: string; test: (b: Buffer) => boolean }[] = [
  { mime: 'image/png', ext: 'png', test: (b) => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: 'image/jpeg', ext: 'jpg', test: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/webp', ext: 'webp', test: (b) => b.length > 12 && b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP' },
  { mime: 'image/gif', ext: 'gif', test: (b) => b.length > 6 && ['GIF87a', 'GIF89a'].includes(b.subarray(0, 6).toString('ascii')) },
];

export type CourseImageValidation = { ok: true; ext: string; mime: string } | { ok: false; error: string };

/** Accepts raw file bytes; refuses anything empty, oversized, or whose content doesn't actually match a supported raster
 * format (SVG is never accepted — it can carry script and external references, same rule as the organisation logo). */
export function validateCourseImage(bytes: Buffer): CourseImageValidation {
  if (!bytes || bytes.length === 0) return { ok: false, error: 'Fichier vide.' };
  if (bytes.length > MAX_COURSE_IMAGE_BYTES) return { ok: false, error: 'Image trop volumineuse (5 Mo maximum).' };
  const format = FORMATS.find((f) => f.test(bytes));
  if (!format) return { ok: false, error: 'Format non pris en charge : utilisez une image PNG, JPEG, WebP ou GIF.' };
  return { ok: true, ext: format.ext, mime: format.mime };
}
