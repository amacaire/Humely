import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { Transporter } from 'nodemailer';
import { SmtpConfigService } from '../smtp/smtp-config.service';

export type SimulationEmail = {
  organizationId: string;
  to: string;
  subject: string;
  senderName: string;
  bodyHtml: string;
  clickUrl: string;
  pixelUrl: string;
};

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly fallbackTransporter: Transporter | null;

  constructor(private readonly smtpConfigService: SmtpConfigService) {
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

  async sendSimulationEmail(email: SimulationEmail) {
    const html = `${this.injectClickLinks(email.bodyHtml, email.clickUrl)}<img src="${email.pixelUrl}" width="1" height="1" alt="" style="display:none" />`;

    // Deliberate security choice: campaigns always send from the organization's own configured
    // and verified sending identity, never a spoofed arbitrary third-party address — the scenario's
    // pretext lives in the display name / subject / body, not in a forged envelope sender.
    const orgConfig = await this.smtpConfigService.resolveForSending(email.organizationId);

    if (orgConfig) {
      const transport = this.smtpConfigService.buildTransport(orgConfig);
      try {
        await transport.sendMail({
          from: `"${email.senderName}" <${orgConfig.fromEmail}>`,
          to: email.to,
          subject: email.subject,
          html,
        });
        return { delivered: true, mode: 'org-smtp' };
      } finally {
        transport.close();
      }
    }

    if (!this.fallbackTransporter) {
      this.logger.log(`[dev] Simulation email queued for ${email.to}: ${email.subject}`);
      return { delivered: false, mode: 'development' };
    }

    await this.fallbackTransporter.sendMail({
      from: `"${email.senderName}" <${process.env.EMAIL_FROM ?? 'no-reply@example.com'}>`,
      to: email.to,
      subject: email.subject,
      html,
    });

    return { delivered: true, mode: 'smtp' };
  }

  /** Replaces any {{link}} placeholder in the scenario body with the real tracking link; falls back to appending a CTA. */
  private injectClickLinks(bodyHtml: string, clickUrl: string) {
    if (bodyHtml.includes('{{link}}')) {
      return bodyHtml.replaceAll('{{link}}', clickUrl);
    }
    return `${bodyHtml}<p><a href="${clickUrl}">Consulter le message</a></p>`;
  }
}
