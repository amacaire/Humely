import { Injectable, Logger } from '@nestjs/common';
import { and, eq, isNull, or } from 'drizzle-orm';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import nodemailer, { Transporter } from 'nodemailer';
import { SmtpConfigService } from '../smtp/smtp-config.service';
import { BrandingService } from '../organizations/branding.service';
import { displayNameFor } from '../portfolio/brand-rules';
import { DatabaseService } from '../db/database.service';
import { studioAssets } from '../db/schema';
import { inlineOwnImages, refCid, type InlineAttachment, type LoadedImage, type OwnImageRef } from '../common/template-compiler/inline-images';
import { senderAddress } from '../common/mail-address';
import { HUMELY_LOGO_CID } from '../common/email-kit/email-kit';
import { humelyLogoAttachment } from '../common/email-kit/humely-logo';

// The social logos shipped with the API (api/public/social-assets). Only these names are ever read from disk.
const SOCIAL_LOGOS = new Set(['facebook', 'instagram', 'linkedin', 'twitter', 'youtube', 'website']);

export const REPORT_TOKEN_HEADER = 'X-PhishAware-Report-Token';

export type SimulationEmail = {
  organizationId: string;
  to: string;
  subject: string;
  senderName: string;
  // Fully rendered already — CampaignQueueService runs both through renderTemplate() (common/template-renderer.ts)
  // before calling here, including the `{{link}}` click-tracking placeholder, so this service has nothing content-
  // related left to resolve. It only adds the tracking pixel (below) and picks the sending transport.
  bodyHtml: string;
  text?: string;
  pixelUrl: string;
  // Same raw token already minted for the click-tracking link (CampaignsService.launch()) — reused,
  // not a second secret. Carried as an internet header, invisible in the rendered message body, so
  // the native "Report Phishing" button (Outlook/Gmail add-in) can read it off the currently-open
  // email and correlate a report back to this exact recipient without the employee doing anything
  // beyond clicking the button.
  reportToken: string;
};

/** A file joined to a transactional e-mail (e.g. the campaign-report PDF) — passed straight through to nodemailer. */
export type EmailAttachment = { filename: string; content: Buffer; contentType?: string; /** Inline image referenced as `cid:` in the HTML. */ cid?: string };

export type TransactionalEmail = {
  /** The organisation whose own SMTP identity sends it; `null` = the platform's (a message that belongs to no single organisation, e.g. a reseller's portfolio summary). */
  organizationId: string | null; to: string; subject: string; html: string; text: string; attachments?: EmailAttachment[];
  /** Additive override of the organization's own SMTP identity's display name/address — never a different
   * transport or credential. Used by course e-mail customization (training/engine/settings.ts); every other
   * caller omits these and gets the organization's configured identity exactly as before. */
  fromNameOverride?: string | null;
  fromEmailOverride?: string | null;
};
export type SenderInfo = { mode: 'org-smtp' | 'smtp' | 'none'; fromEmail: string | null; fromName: string | null };

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly fallbackTransporter: Transporter | null;

  constructor(private readonly smtpConfigService: SmtpConfigService, private readonly branding: BrandingService, private readonly database: DatabaseService) {
    const host = process.env.SMTP_HOST;
    this.fallbackTransporter = host
      ? nodemailer.createTransport({
          host,
          port: Number(process.env.SMTP_PORT ?? 587),
          secure: process.env.SMTP_SECURE === 'true',
          auth: process.env.SMTP_USER
            ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
            : undefined,
        })
      : null;
  }

  /** Which identity a transactional e-mail of this organization would leave from — the organization's own SMTP first, then the
   * server-wide one, otherwise nothing (development). Never reveals a credential. */
  async senderFor(organizationId: string): Promise<SenderInfo> {
    const orgConfig = await this.smtpConfigService.resolveForSending(organizationId);
    if (orgConfig) return { mode: 'org-smtp', fromEmail: orgConfig.fromEmail, fromName: orgConfig.fromName };
    if (this.fallbackTransporter) return { mode: 'smtp', fromEmail: process.env.EMAIL_FROM ?? 'no-reply@example.com', fromName: 'Humely' };
    return { mode: 'none', fromEmail: null, fromName: null };
  }

  /**
   * The images this API serves (social logos, studio library pictures) are carried inside the message, not fetched by the recipient's
   * mail client: a stored body points at the API's own origin, which the recipient may not be able to reach at all.
   * `cache`: a campaign's sender reads each image once for all its recipients (same pictures, only the personalisation differs).
   */
  private async inlineImages(html: string, organizationId: string | null, cache?: Map<string, Promise<LoadedImage | null>>): Promise<{ html: string; attachments: InlineAttachment[] }> {
    if (!html.includes('/social-assets/') && !html.includes('/studio-assets/')) return { html, attachments: [] };
    return inlineOwnImages(html, (ref: OwnImageRef) => {
      if (!cache) return this.readOwnImage(ref, organizationId);
      const key = refCid(ref);
      let image = cache.get(key);
      if (!image) {
        image = this.readOwnImage(ref, organizationId);
        cache.set(key, image);
        // A failed read (a transient database error) is not kept: the next recipient tries again.
        image.catch(() => cache.delete(key));
      }
      return image;
    });
  }

  private async readOwnImage(ref: OwnImageRef, organizationId: string | null): Promise<LoadedImage | null> {
    if (ref.kind === 'social') {
      if (!SOCIAL_LOGOS.has(ref.name.toLowerCase())) return null;
      try {
        return { contentType: 'image/png', content: await readFile(join(__dirname, '..', '..', 'public', 'social-assets', `${ref.name.toLowerCase()}.png`)) };
      } catch { return null; }
    }
    if (!this.database.enabled) return null;
    const scope = organizationId ? or(eq(studioAssets.organizationId, organizationId), isNull(studioAssets.organizationId)) : isNull(studioAssets.organizationId);
    const [row] = await this.database.client.select({ mime: studioAssets.mime, data: studioAssets.data }).from(studioAssets).where(and(eq(studioAssets.id, ref.id), scope));
    return row ? { contentType: row.mime, content: Buffer.from(row.data) } : null;
  }

  /**
   * A plain transactional message (no tracking pixel, no click rewriting, no phishing-report header — the opposite of a simulation).
   * Same sender resolution as simulations: the organization's own verified SMTP, never a spoofed identity. Throws when the server
   * refuses it; returns `delivered: false` (development) when no transport exists at all, so the caller can say so honestly.
   */
  async sendTransactional(mail: TransactionalEmail): Promise<{ delivered: boolean; mode: 'org-smtp' | 'smtp' | 'development' }> {
    const inlined = await this.inlineImages(mail.html, mail.organizationId);
    // Humely's own logo travels inside the message (never a remote image) whenever the markup refers to it and the caller did not attach it itself.
    const ownLogo = inlined.html.includes(`cid:${HUMELY_LOGO_CID}`) && !(mail.attachments ?? []).some((a) => a.cid === HUMELY_LOGO_CID) ? humelyLogoAttachment() : null;
    const common = { to: mail.to, subject: mail.subject, html: inlined.html, text: mail.text, attachments: [...(mail.attachments ?? []), ...(ownLogo ? [ownLogo] : []), ...inlined.attachments], textEncoding: 'quoted-printable' as const, headers: { 'Auto-Submitted': 'auto-generated', 'X-Auto-Response-Suppress': 'All' } };
    const orgConfig = mail.organizationId ? await this.smtpConfigService.resolveForSending(mail.organizationId) : null;
    // A client wearing its cabinet's brand sends under the cabinet's display name; the ADDRESS stays the client's own SMTP identity (never a spoofed one). An
    // explicit override (course e-mail customisation) wins. Simulations never come through here: they keep their scenario's sender.
    const brandName = mail.organizationId && !mail.fromNameOverride ? await this.branding.senderName(mail.organizationId).catch(() => null) : null;
    if (orgConfig) {
      // Re-checked at every use, and connected to the checked address (the name may resolve elsewhere since it was saved).
      const transport = await this.smtpConfigService.openTransport(orgConfig);
      try {
        await transport.sendMail({ ...common, from: { name: displayNameFor({ override: mail.fromNameOverride, brand: brandName, configured: orgConfig.fromName }), address: mail.fromEmailOverride ?? orgConfig.fromEmail } });
        return { delivered: true, mode: 'org-smtp' };
      } finally {
        transport.close();
      }
    }
    if (!this.fallbackTransporter) {
      this.logger.log(`[dev] Transactional email not sent (no SMTP configured) to ${mail.to}: ${mail.subject}`);
      return { delivered: false, mode: 'development' };
    }
    await this.fallbackTransporter.sendMail({ ...common, from: { name: displayNameFor({ brand: brandName, configured: 'Humely' }), address: process.env.EMAIL_FROM ?? 'no-reply@example.com' } });
    return { delivered: true, mode: 'smtp' };
  }

  /** One simulation e-mail on its own (a single send). A campaign's delivery opens one sender for all its e-mails instead. */
  async sendSimulationEmail(email: SimulationEmail) {
    const sender = await this.openSimulationSender(email.organizationId);
    try {
      return await sender.send(email);
    } finally {
      sender.close();
    }
  }

  /**
   * What a campaign's delivery sends through: the organisation's SMTP settings read (and their password decrypted) once, the host checked
   * once, ONE pooled connection reused for every message, and the images carried inside the message read once — they used to be redone
   * for each recipient. The caller closes it.
   */
  async openSimulationSender(organizationId: string): Promise<{ send: (email: SimulationEmail) => Promise<{ delivered: boolean; mode: 'org-smtp' | 'smtp' | 'development' }>; close: () => void }> {
    // Deliberate security choice: campaigns always send from the organization's own configured
    // and verified sending identity, never a spoofed arbitrary third-party address — the scenario's
    // pretext lives in the display name / subject / body, not in a forged envelope sender.
    const orgConfig = await this.smtpConfigService.resolveForSending(organizationId);
    const transport = orgConfig ? await this.smtpConfigService.openTransport(orgConfig, { pooled: true }) : null;
    const images = new Map<string, Promise<LoadedImage | null>>();
    return {
      send: (email) => this.deliverSimulation(email, orgConfig, transport, images),
      close: () => transport?.close(),
    };
  }

  private async deliverSimulation(
    email: SimulationEmail,
    orgConfig: Awaited<ReturnType<SmtpConfigService['resolveForSending']>>,
    transport: Transporter | null,
    images: Map<string, Promise<LoadedImage | null>>,
  ): Promise<{ delivered: boolean; mode: 'org-smtp' | 'smtp' | 'development' }> {
    // No `display:none`: a 1x1 image is already visually imperceptible on its own, so hiding it with CSS buys
    // nothing — except being exactly the signature several corporate mail-security gateways (Microsoft Defender
    // for Office 365 Safe Links among them) specifically scan for to detect and silently drop a "hidden tracking
    // pixel" before it ever reaches the inbox, which would make opens under-report for precisely the security-
    // conscious organizations this product is built for.
    const html = `${email.bodyHtml}<img src="${email.pixelUrl}" width="1" height="1" alt="" style="border:0" />`;
    const inlined = await this.inlineImages(html, email.organizationId, images);

    const headers = { [REPORT_TOKEN_HEADER]: email.reportToken };
    const text = email.text;

    if (orgConfig && transport) {
      await transport.sendMail({
        // Never a concatenated string: the display name is authored content (see common/mail-address.ts).
        from: senderAddress(email.senderName, orgConfig.fromEmail),
        to: email.to,
        subject: email.subject,
        html: inlined.html,
        text,
        headers,
        attachments: inlined.attachments,
      });
      return { delivered: true, mode: 'org-smtp' };
    }

    if (!this.fallbackTransporter) {
      this.logger.log(`[dev] Simulation email queued for ${email.to}: ${email.subject}`);
      return { delivered: false, mode: 'development' };
    }

    await this.fallbackTransporter.sendMail({
      from: senderAddress(email.senderName, process.env.EMAIL_FROM ?? 'no-reply@example.com'),
      to: email.to,
      subject: email.subject,
      html: inlined.html,
      text,
      headers,
      attachments: inlined.attachments,
    });

    return { delivered: true, mode: 'smtp' };
  }
}
