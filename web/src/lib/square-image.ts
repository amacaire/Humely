import { tr } from './i18n';
export const SQUARE_IMAGE_SIZE = 256;
export const MAX_SQUARE_IMAGE_BYTES = 100 * 1024;
const ACCEPTED = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_SOURCE_BYTES = 8 * 1024 * 1024;

export class SquareImageError extends Error {}

export const isAcceptedSquareImageType = (type: string) => ACCEPTED.includes(type);

/** Bytes of the payload of a data URL (base64 length × 3/4, minus padding). */
export const dataUrlBytes = (dataUrl: string) => {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return Math.floor((b64.length * 3) / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
};

/**
 * Turns the picked file into a small square image: centre-cropped to 256×256 and re-encoded (PNG, or WebP/JPEG when it
 * must be smaller). Used for both the organisation logo and a personal avatar — everything happens in the browser;
 * re-encoding also drops any metadata the original file carried.
 */
export async function prepareSquareImage(file: File): Promise<string> {
  if (!isAcceptedSquareImageType(file.type)) throw new SquareImageError(tr('Format non pris en charge : utilisez une image PNG, JPEG ou WebP.'));
  if (file.size > MAX_SOURCE_BYTES) throw new SquareImageError(tr('Ce fichier est trop volumineux (8 Mo maximum).'));
  const bitmap = await createImageBitmap(file).catch(() => { throw new SquareImageError(tr('Impossible de lire cette image.')); });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = SQUARE_IMAGE_SIZE;
  canvas.height = SQUARE_IMAGE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new SquareImageError(tr('Impossible de préparer l’image.'));
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SQUARE_IMAGE_SIZE, SQUARE_IMAGE_SIZE);
  bitmap.close?.();
  // Transparency stays PNG; if that is too heavy, fall back to WebP then JPEG.
  for (const [type, quality] of [['image/png', undefined], ['image/webp', 0.9], ['image/webp', 0.75], ['image/jpeg', 0.8]] as const) {
    const out = canvas.toDataURL(type, quality);
    if (out.startsWith(`data:${type}`) && dataUrlBytes(out) <= MAX_SQUARE_IMAGE_BYTES) return out;
  }
  throw new SquareImageError(tr('Image trop détaillée : choisissez une image plus simple.'));
}

/** Largest box an organisation logo is fitted into (never cropped: a wide logo stays wide). */
export const LOGO_MAX = { width: 480, height: 160 };

/**
 * The organisation logo: fitted, NOT cropped, into 480×160 (proportions kept), and encoded as PNG (transparency kept) or, when
 * too heavy, JPEG on white — never WebP, which PDFs and several mail clients (Outlook) cannot show. Same 100 KB ceiling as the
 * API. Everything happens in the browser; re-encoding also drops any metadata the original file carried.
 */
export async function prepareLogoImage(file: File): Promise<string> {
  if (!isAcceptedSquareImageType(file.type)) throw new SquareImageError(tr('Format non pris en charge : utilisez une image PNG, JPEG ou WebP.'));
  if (file.size > MAX_SOURCE_BYTES) throw new SquareImageError(tr('Ce fichier est trop volumineux (8 Mo maximum).'));
  const bitmap = await createImageBitmap(file).catch(() => { throw new SquareImageError(tr('Impossible de lire cette image.')); });
  const scale = Math.min(1, LOGO_MAX.width / bitmap.width, LOGO_MAX.height / bitmap.height);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new SquareImageError(tr('Impossible de préparer l’image.'));
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);
  const png = canvas.toDataURL('image/png');
  if (png.startsWith('data:image/png') && dataUrlBytes(png) <= MAX_SQUARE_IMAGE_BYTES) { bitmap.close?.(); return png; }
  // JPEG has no transparency: draw on white first.
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  bitmap.close?.();
  for (const quality of [0.9, 0.8, 0.7]) {
    const jpeg = canvas.toDataURL('image/jpeg', quality);
    if (jpeg.startsWith('data:image/jpeg') && dataUrlBytes(jpeg) <= MAX_SQUARE_IMAGE_BYTES) return jpeg;
  }
  throw new SquareImageError(tr('Image trop détaillée : choisissez une image plus simple.'));
}
