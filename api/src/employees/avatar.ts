import { validateCourseImage } from '../training/course-image';

/** A profile photo is smaller than a course image; the format rules are the same (magic bytes, never SVG), and no animated GIF. */
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export function validateAvatar(bytes: Buffer): { ok: true; ext: string } | { ok: false; error: string } {
  if (bytes.length > MAX_AVATAR_BYTES) return { ok: false, error: 'Photo trop volumineuse (2 Mo maximum).' };
  const checked = validateCourseImage(bytes);
  if (!checked.ok) return checked;
  if (checked.ext === 'gif') return { ok: false, error: 'Format non pris en charge : utilisez une image PNG, JPEG ou WebP.' };
  return { ok: true, ext: checked.ext };
}
