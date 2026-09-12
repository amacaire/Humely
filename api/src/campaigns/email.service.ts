import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { Transporter } from 'nodemailer';

export type SimulationEmail = {
  to: string;
  campaignName: string;
  trackingUrl: string;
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
    if (!this.transporter) {
      this.logger.log(`[dev] Simulation email queued for ${email.to}: ${email.campaignName}`);
      return { delivered: false, mode: 'development' };
    }

    await this.transporter.sendMail({
      from: process.env.EMAIL_FROM ?? 'no-reply@example.com',
      to: email.to,
      subject: email.campaignName,
      text: `Ceci est une simulation de sensibilisation. Lien de suivi : ${email.trackingUrl}`,
      html: `<p>Ceci est une simulation de sensibilisation.</p><p><a href="${email.trackingUrl}">Consulter le message</a></p>`,
    });

    return { delivered: true, mode: 'smtp' };
  }
}
