import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { organizations } from '../db/schema';
import type { EmailAttachment } from '../campaigns/email.service';
import { EMAIL_LOGO_CID, decodeLogo, isPrintableLogo, publicLogoPath, type DecodedLogo } from './branding';

/** What employee-facing pages show at the top: the organisation's name and logo (Paramètres → Général). */
export type PublicBranding = { name: string; logoUrl: string | null };

/**
 * The organisation's identity applied outside the admin app: employee pages (League, Mon espace, course player, post-click
 * page), the e-mails sent to employees (course invitations and reminders, League recap) and the PDFs (reports, certificates).
 * One source: organizations.name and organizations.logo_data_url.
 */
@Injectable()
export class BrandingService {
  constructor(private readonly database: DatabaseService) {}

  /**
   * The identity an organisation shows: its own, or — when it wears a cabinet's brand (organizations.brand_organization_id) — the CABINET's name and
   * logo. The logo is read from, and its public URL built on, the organisation that OWNS it. A cabinet without a logo shows none (never the client's
   * own mixed with the cabinet's name).
   */
  private async row(organizationId: string): Promise<{ name: string; logo: string | null; logoOwnerId: string } | null> {
    const [org] = await this.database.client.select({ name: organizations.name, logo: organizations.logoDataUrl, brandOrganizationId: organizations.brandOrganizationId }).from(organizations).where(eq(organizations.id, organizationId));
    if (!org) return null;
    if (org.brandOrganizationId) {
      const [cabinet] = await this.database.client.select({ name: organizations.name, logo: organizations.logoDataUrl }).from(organizations).where(eq(organizations.id, org.brandOrganizationId));
      if (cabinet) return { name: cabinet.name, logo: cabinet.logo, logoOwnerId: org.brandOrganizationId };
    }
    return { name: org.name, logo: org.logo, logoOwnerId: organizationId };
  }

  /** The display name transactional e-mails of this organisation leave under when it wears a cabinet's brand (null: the organisation's own). */
  async senderName(organizationId: string): Promise<string | null> {
    const [org] = await this.database.client.select({ brandOrganizationId: organizations.brandOrganizationId }).from(organizations).where(eq(organizations.id, organizationId));
    if (!org?.brandOrganizationId) return null;
    const [cabinet] = await this.database.client.select({ name: organizations.name, sender: organizations.brandSenderName }).from(organizations).where(eq(organizations.id, org.brandOrganizationId));
    return cabinet ? (cabinet.sender?.trim() || cabinet.name) : null;
  }

  async logo(organizationId: string): Promise<DecodedLogo | null> {
    return decodeLogo((await this.row(organizationId))?.logo);
  }

  async publicBranding(organizationId: string): Promise<PublicBranding> {
    const org = await this.row(organizationId);
    const logo = decodeLogo(org?.logo);
    return { name: org?.name ?? '', logoUrl: logo && org ? publicLogoPath(org.logoOwnerId, logo) : null };
  }

  /** The logo as an inline attachment of an e-mail (`cid:`), or null (no logo, or WebP): the e-mail then shows the name. */
  async emailLogo(organizationId: string): Promise<{ cid: string; attachment: EmailAttachment } | null> {
    const logo = await this.logo(organizationId);
    if (!isPrintableLogo(logo)) return null;
    return { cid: EMAIL_LOGO_CID, attachment: { filename: logo.mime === 'image/png' ? 'logo.png' : 'logo.jpg', content: logo.bytes, contentType: logo.mime, cid: EMAIL_LOGO_CID } };
  }

  /** Name and PNG/JPEG logo for a PDF (certificate). */
  async pdfIdentity(organizationId: string): Promise<{ name: string; logo: Buffer | null }> {
    const org = await this.row(organizationId);
    const logo = decodeLogo(org?.logo);
    return { name: org?.name ?? '', logo: isPrintableLogo(logo) ? logo.bytes : null };
  }

  /** PNG/JPEG bytes for a PDF, or null. */
  async pdfLogo(organizationId: string): Promise<Buffer | null> {
    const logo = await this.logo(organizationId);
    return isPrintableLogo(logo) ? logo.bytes : null;
  }
}
