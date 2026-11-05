// Pure module (Jest-testable): turning the organisation's stored logo (a validated data URL, organizations.logo_data_url) into
// what each surface can use. Web pages take PNG, JPEG and WebP; e-mails and PDFs only PNG and JPEG (pdfkit cannot draw WebP,
// and several mail clients — Outlook among them — do not display it): there, a WebP logo falls back to the organisation's name.

import { createHash } from 'node:crypto';

export type DecodedLogo = { mime: 'image/png' | 'image/jpeg' | 'image/webp'; bytes: Buffer; version: string };

const DATA_URL = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/;

/** The stored data URL decoded, with a short version hash (changes whenever the logo does: cache-busting). Null when absent or unreadable. */
export function decodeLogo(dataUrl: string | null | undefined): DecodedLogo | null {
  if (!dataUrl) return null;
  const match = DATA_URL.exec(dataUrl);
  if (!match) return null;
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length === 0) return null;
  return { mime: match[1] as DecodedLogo['mime'], bytes, version: createHash('sha256').update(bytes).digest('hex').slice(0, 12) };
}

/** PNG or JPEG only: what e-mails and PDFs can show. */
export const isPrintableLogo = (logo: DecodedLogo | null): logo is DecodedLogo => Boolean(logo && (logo.mime === 'image/png' || logo.mime === 'image/jpeg'));

/** Content-ID of the logo embedded in e-mails (an inline attachment, never a remote image). */
export const EMAIL_LOGO_CID = 'org-logo@humely';

/** Public URL path (relative to the API's /api/v1) of the organisation's logo, versioned so it can be cached for long. */
export const publicLogoPath = (organizationId: string, logo: DecodedLogo) => logoPathFromVersion(organizationId, logo.version);

/** The same path from the stored version alone (organizations.logo_version) — what lists use, so they never load the image to build a URL. */
export const logoPathFromVersion = (organizationId: string, version: string | null | undefined): string | null =>
  version ? `/public/branding/${organizationId}/logo?v=${version}` : null;
