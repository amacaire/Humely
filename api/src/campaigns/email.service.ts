import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { Transporter } from 'nodemailer';

export type SimulationEmail = {
  to: string;
  subject: string;
  senderName: string;
  senderEmail: string;
  bodyHtml: string;
  clickUrl: string;
  pixelUrl: string;
};

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly transporter: Transporter | null;

  constructor() {
    const host = process.env.SMTP_HOST;
    this.transporter = host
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

    if (!this.transporter) {
      this.logger.log(`[dev] Simulation email queued for ${email.to}: ${email.subject}`);
      return { delivered: false, mode: 'development' };
    }

    await this.transporter.sendMail({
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
