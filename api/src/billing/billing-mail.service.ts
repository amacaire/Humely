import { Injectable, Logger } from '@nestjs/common';
import { and, eq, gte } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../campaigns/email.service';
import { DatabaseService } from '../db/database.service';
import { auditLogs } from '../db/schema';
import { NotificationsService } from '../notifications/notifications.service';
import type { RenderedEmail } from './billing-email';

const MANAGE = 'organization.settings.manage';

/**
 * Sends the platform's e-mails about an organisation's subscription to the people who can manage it. They leave from Humely's own sender: `organizationId: null`
 * means "not the customer's SMTP" (a billing message must never depend on, nor go through, the mail server of the customer it is about). `once` makes a message
 * idempotent: a webhook Stripe redelivers, or retries of one failed payment, must not mail the same people twice for the same event.
 */
@Injectable()
export class BillingMailService {
  private readonly logger = new Logger(BillingMailService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly email: EmailService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async sendToManagers(organizationId: string, mail: RenderedEmail, once?: { auditAction: string; since: Date }): Promise<{ sent: number; skipped: 'ALREADY_SENT' | 'NO_RECIPIENT' | null; delivered: boolean }> {
    if (once) {
      const [already] = await this.database.client
        .select({ id: auditLogs.id })
        .from(auditLogs)
        .where(and(eq(auditLogs.action, once.auditAction), eq(auditLogs.resourceId, organizationId), gte(auditLogs.createdAt, once.since)))
        .limit(1);
      if (already) return { sent: 0, skipped: 'ALREADY_SENT', delivered: false };
    }
    const recipients = await this.notifications.emailsForPermission(organizationId, MANAGE);
    if (recipients.length === 0) return { sent: 0, skipped: 'NO_RECIPIENT', delivered: false };
    let sent = 0;
    let delivered = false;
    for (const to of recipients) {
      try {
        const result = await this.email.sendTransactional({ organizationId: null, to, subject: mail.subject, html: mail.html, text: mail.text });
        sent += 1;
        delivered = delivered || result.delivered;
      } catch (error) {
        this.logger.error(`Billing e-mail "${mail.subject}" to a manager of ${organizationId} failed: ${(error as Error).message}`);
      }
    }
    if (once && sent > 0) {
      await this.audit.record({ organizationId: null, actorEmail: 'system', action: once.auditAction, resourceType: 'organization', resourceId: organizationId, metadata: { recipients: sent, delivered } });
    }
    return { sent, skipped: null, delivered };
  }
}
