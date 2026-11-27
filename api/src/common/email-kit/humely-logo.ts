import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { HUMELY_LOGO_CID } from './email-kit';

/** api/assets/brand/humely-logo-email.png: Humely's logo at twice its display size (202×80, a few KB), from src/ and from dist/ alike. */
let cached: Buffer | null | undefined;
export function humelyLogoBytes(): Buffer | null {
  if (cached !== undefined) return cached;
  const candidates = [resolve(__dirname, '../../../assets/brand/humely-logo-email.png'), resolve(process.cwd(), 'assets/brand/humely-logo-email.png'), resolve(process.cwd(), 'api/assets/brand/humely-logo-email.png')];
  const found = candidates.find((file) => existsSync(file));
  try { cached = found ? readFileSync(found) : null; } catch { cached = null; }
  return cached;
}

/** The inline attachment for a message that refers to `cid:humely-logo@humely`; null when the file is not there (the message then shows the alt text). */
export function humelyLogoAttachment(): { filename: string; content: Buffer; contentType: string; cid: string } | null {
  const content = humelyLogoBytes();
  return content ? { filename: 'humely-logo.png', content, contentType: 'image/png', cid: HUMELY_LOGO_CID } : null;
}

/** For a preview shown in the browser (an iframe cannot resolve `cid:`): the same markup with the logo inlined as a data URI. Never used for a message that is sent. */
export function withInlineLogoForPreview(html: string): string {
  const logo = humelyLogoBytes();
  return logo ? html.split(`cid:${HUMELY_LOGO_CID}`).join(`data:image/png;base64,${logo.toString('base64')}`) : html;
}
