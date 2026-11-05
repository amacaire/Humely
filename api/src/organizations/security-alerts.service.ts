import { Injectable, Logger } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { customRoles, organizationMembers, organizations, users } from '../db/schema';
import { EmailService } from '../campaigns/email.service';
import { NotificationsService, type NotificationType } from '../notifications/notifications.service';
import { effectivePermissions, type Role } from '../auth/permissions';
import { renderSecurityAlertEmail } from './security-alert-email';

export type AlertAudience = 'OWNERS' | 'MANAGERS';

const appBase = () => (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');

/**
 * Security-sensitive changes of an organisation, told to the people accountable for it — in the app (a notification nobody can
 * opt out of) AND by e-mail (a session may be compromised or unattended: the e-mail reaches the person anyway). `OWNERS` = the
 * organisation's owners; `MANAGERS` = everyone who may manage its settings. The author is left out when `exceptUserId` is given.
 * Never fails the action that triggered it: an alert that cannot be sent is logged.
 */
@Injectable()
export class SecurityAlertsService {
  private readonly logger = new Logger(SecurityAlertsService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly email: EmailService,
    private readonly notifications: NotificationsService,
  ) {}

  private async recipients(organizationId: string, audience: AlertAudience, exceptUserId?: string) {
    const members = await this.database.client
      .select({ userId: organizationMembers.userId, email: users.email, role: organizationMembers.role, grants: organizationMembers.permissionGrants, revokes: organizationMembers.permissionRevokes, customRoleId: organizationMembers.customRoleId, customRolePermissions: customRoles.permissions })
      .from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .leftJoin(customRoles, eq(customRoles.id, organizationMembers.customRoleId))
      .where(and(eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.status, 'ACTIVE'), eq(users.isActive, true)));
    return members.filter((m) => m.userId !== exceptUserId && (audience === 'OWNERS'
      ? m.role === 'OWNER'
      : effectivePermissions(m.role as Role, m.grants as string[], m.revokes as string[], m.customRoleId ? (m.customRolePermissions as string[]) : undefined).includes('organization.settings.manage')));
  }

  /** The same alert e-mail, to given ADDRESSES rather than to an audience — a sign-in address that changed is told to both
   * the old and the new one (the old one may be the only one the real person still reads). E-mail only, never throws. */
  async tellAddresses(organizationId: string, addresses: string[], input: { title: string; lines: string[]; actorEmail: string; link: string }) {
    let emailed = 0;
    try {
      const [org] = await this.database.client.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, organizationId));
      const mail = renderSecurityAlertEmail({ orgName: org?.name ?? '', title: input.title, lines: input.lines, actorEmail: input.actorEmail, at: new Date(), url: `${appBase()}${input.link}` });
      for (const to of [...new Set(addresses)]) {
        try {
          if ((await this.email.sendTransactional({ organizationId, to, subject: mail.subject, html: mail.html, text: mail.text })).delivered) emailed += 1;
        } catch (error) {
          this.logger.warn(`address-change e-mail not sent (org=${organizationId}): ${(error as Error).message}`);
        }
      }
    } catch (error) {
      this.logger.error(`address-change alert failed (org=${organizationId}): ${(error as Error).message}`);
    }
    return { emailed };
  }

  async alert(organizationId: string, input: { audience: AlertAudience; exceptUserId?: string; type: NotificationType; title: string; lines: string[]; actorEmail: string; link: string }) {
    try {
      const people = await this.recipients(organizationId, input.audience, input.exceptUserId);
      if (people.length === 0) return { notified: 0, emailed: 0 };
      await this.notifications.notifyUsers(organizationId, people.map((p) => p.userId), { type: input.type, title: input.title, body: input.lines.join(' '), link: input.link });
      const [org] = await this.database.client.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, organizationId));
      const mail = renderSecurityAlertEmail({ orgName: org?.name ?? '', title: input.title, lines: input.lines, actorEmail: input.actorEmail, at: new Date(), url: `${appBase()}${input.link}` });
      let emailed = 0;
      for (const person of people) {
        try {
          const sent = await this.email.sendTransactional({ organizationId, to: person.email, subject: mail.subject, html: mail.html, text: mail.text });
          if (sent.delivered) emailed += 1;
        } catch (error) {
          this.logger.warn(`security alert e-mail not sent (org=${organizationId}): ${(error as Error).message}`);
        }
      }
      return { notified: people.length, emailed };
    } catch (error) {
      this.logger.error(`security alert failed (org=${organizationId}): ${(error as Error).message}`);
      return { notified: 0, emailed: 0 };
    }
  }
}
