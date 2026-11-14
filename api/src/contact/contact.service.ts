import { Injectable, Logger } from '@nestjs/common';
import { desc } from 'drizzle-orm';
import nodemailer, { Transporter } from 'nodemailer';
import { DatabaseService } from '../db/database.service';
import { contactMessages } from '../db/schema';
import { validateContactMessage, type ContactTopic } from './contact-message';

const MAX_ADMIN_LIST_ROWS = 200;

/** Small, dedicated transporter built straight from the same root-level SMTP env vars EmailService's
 * fallbackTransporter uses — deliberately NOT a reuse of EmailService.sendTransactional(), which requires a
 * non-nullable organizationId and tries per-organization SMTP resolution first. A contact-form submission has
 * no organization yet, so it needs the platform's own mailbox, not a tenant's. Optional: without
 * CONTACT_NOTIFICATION_EMAIL (or SMTP_HOST) configured, submissions are still stored — this is a notification,
 * never the record of truth. */
function buildNotificationTransporter(): Transporter | null {
  const host = process.env.SMTP_HOST;
  if (!host) return null;
  return nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
  });
}

const TOPIC_LABELS: Record<ContactTopic, string> = {
  partenaire: 'Partenariat / cabinet de conseil',
  tarification: 'Tarification',
  devis: 'Demande de devis',
  produit: 'Produit',
  autre: 'Autre',
  support: 'Support client (centre d’aide)',
};

@Injectable()
export class ContactService {
  private readonly logger = new Logger(ContactService.name);
  private readonly notificationTransporter = buildNotificationTransporter();

  constructor(private readonly database: DatabaseService) {}

  /** Validates, stores, then best-effort notifies. Returns `null` for a honeypot hit so the controller can
   * answer with the same fake success a real visitor gets, without storing anything. A notification failure
   * never loses the submission — it's already committed to the database first. */
  async submit(input: unknown): Promise<{ id: string } | null> {
    const message = validateContactMessage(input);
    if (!message) return null;

    const [row] = await this.database.client
      .insert(contactMessages)
      .values({
        name: message.name,
        email: message.email,
        organizationName: message.organizationName,
        topic: message.topic,
        message: message.message,
      })
      .returning({ id: contactMessages.id });

    await this.notify(message);
    return { id: row.id };
  }

  private async notify(message: { name: string; email: string; organizationName: string | null; topic: ContactTopic; message: string }) {
    const to = process.env.CONTACT_NOTIFICATION_EMAIL;
    if (!to || !this.notificationTransporter) return;
    try {
      await this.notificationTransporter.sendMail({
        to,
        from: process.env.EMAIL_FROM ?? 'no-reply@example.com',
        replyTo: message.email,
        subject: `[Contact Humely] ${TOPIC_LABELS[message.topic]} — ${message.name}`,
        text: [
          `Nom : ${message.name}`,
          `E-mail : ${message.email}`,
          message.organizationName ? `Entreprise : ${message.organizationName}` : null,
          `Sujet : ${TOPIC_LABELS[message.topic]}`,
          '',
          message.message,
        ]
          .filter((line) => line !== null)
          .join('\n'),
      });
    } catch (error) {
      // Never let a notification failure surface to the visitor or lose the already-stored submission.
      this.logger.warn(`Contact notification email failed to send: ${(error as Error).message}`);
    }
  }

  async list() {
    return this.database.client.select().from(contactMessages).orderBy(desc(contactMessages.createdAt)).limit(MAX_ADMIN_LIST_ROWS);
  }
}
