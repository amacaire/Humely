// Client-side half of api/src/common/small-image.ts's validation: a small raster image read as a data: URL for
// an upload field in the visual editor (the page background, an IMAGE block's own src). The server re-validates
// independently (magic bytes, true decoded size) — this is purely immediate UI feedback, never the real guarantee.

import { MAX_SMALL_IMAGE_BYTES } from './template-blocks';

export const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export function readImageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Returns a user-facing French error message, or null when the file passes the same checks the server applies. */
export function validateImageFile(file: File): string | null {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return 'Format non pris en charge : utilisez une image PNG, JPEG ou WebP.';
  if (file.size > MAX_SMALL_IMAGE_BYTES) return 'Image trop volumineuse (100 Ko maximum).';
  return null;
}
