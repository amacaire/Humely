import { withInlineLogoForPreview } from '../common/email-kit/humely-logo';
import { BrandingService } from '../organizations/branding.service';
import { Injectable, Logger } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { EmailService } from '../campaigns/email.service';
import { DatabaseService } from '../db/database.service';
import { awarenessPrograms, trainingAssignments } from '../db/schema';
import { NotificationsService } from '../notifications/notifications.service';
import { groupKeys } from '../notifications/notification-rules';
import { inviteFailureReason } from './course-invite-reason';
import { renderCourseInviteEmail, type CourseInviteData } from './course-invite-email';

export type InviteJob = {
  assignmentId: string;
  organizationId: string;
  to: string;
  data: CourseInviteData;
};

const CONCURRENCY = 4; // gentle on the organization's SMTP provider (most rate-limit hard)
export const NO_TRANSPORT_REASON = 'Aucun serveur d’envoi configuré : transmettez le lien manuellement (Paramètres → E-mail).';

export const appBaseUrl = () => (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');

/**
 * Sends the personal course link by e-mail, in the background: the assignment request returns at once, each person's delivery then
 * settles on their assignment (SENT, or FAILED with a short human reason) — so a slow or refusing SMTP server never blocks or breaks
 * the assignment itself, and nothing is ever reported as sent that was not.
 */
@Injectable()
export class CourseInviteService {
  private readonly logger = new Logger(CourseInviteService.name);

  constructor(private readonly database: DatabaseService, private readonly email: EmailService, private readonly branding: BrandingService, private readonly notifications: NotificationsService) {}

  sender(organizationId: string) { return this.email.senderFor(organizationId); }

  /** What a person would receive — rendered with an example first name and link, for the assignment dialog's preview. */
  preview(data: Omit<CourseInviteData, 'firstName' | 'url'>) {
    // Shown in an iframe of the app, which cannot resolve `cid:`: Humely's mark is inlined for the preview only (the sent message embeds it as an attachment).
    const mail = renderCourseInviteEmail({ ...data, firstName: 'Camille', url: `${appBaseUrl()}/cours/exemple-de-lien-personnel` });
    return { ...mail, html: withInlineLogoForPreview(mail.html) };
  }

  /** Marks the jobs PENDING (awaited, so the caller's response is truthful), then delivers them in the background. */
  async dispatch(jobs: InviteJob[]) {
    if (jobs.length === 0) return;
    // The dispatch time and attempt count are what let a restart that left an invitation PENDING be detected and retried (CourseLearningService.retryInvites).
    for (const job of jobs) await this.database.client.update(trainingAssignments).set({ inviteStatus: 'PENDING', inviteError: null, inviteDispatchedAt: new Date(), inviteAttempts: sql`${trainingAssignments.inviteAttempts} + 1` }).where(eq(trainingAssignments.id, job.assignmentId));
    void this.run(jobs).catch((cause) => this.logger.error(`invite batch crashed: ${cause instanceof Error ? cause.message : 'unknown'}`));
  }

  private async run(jobs: InviteJob[]) {
    const queue = [...jobs];
    // The organisation's logo, read once per batch and embedded in every message (inline attachment).
    const logos = new Map<string, Awaited<ReturnType<BrandingService['emailLogo']>>>();
    for (const orgId of new Set(jobs.map((j) => j.organizationId))) logos.set(orgId, await this.branding.emailLogo(orgId).catch(() => null));
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) await this.deliver(job, logos.get(job.organizationId) ?? null);
    }));
  }

  private async deliver(job: InviteJob, logo: Awaited<ReturnType<BrandingService['emailLogo']>>) {
    const set = { inviteStatus: 'FAILED' as 'FAILED' | 'SENT', inviteSentAt: null as Date | null, inviteError: null as string | null };
    try {
      const mail = renderCourseInviteEmail({ ...job.data, logoCid: logo?.cid ?? null });
      const result = await this.email.sendTransactional({ organizationId: job.organizationId, to: job.to, subject: mail.subject, html: mail.html, text: mail.text, attachments: logo ? [logo.attachment] : undefined, fromNameOverride: job.data.senderNameOverride, fromEmailOverride: job.data.senderEmailOverride });
      if (result.delivered) { set.inviteStatus = 'SENT'; set.inviteSentAt = new Date(); }
      else set.inviteError = NO_TRANSPORT_REASON;
    } catch (cause) {
      set.inviteError = inviteFailureReason(cause);
      this.logger.warn(`course invite to assignment ${job.assignmentId} failed: ${cause instanceof Error ? cause.message : 'unknown'}`);
    }
    await this.database.client.update(trainingAssignments).set({ ...set, inviteError: set.inviteError?.slice(0, 200) ?? null }).where(eq(trainingAssignments.id, job.assignmentId));
    if (set.inviteStatus === 'FAILED') await this.tellAdministrators(job, set.inviteError).catch((cause) => this.logger.warn(`invite failure notice not sent: ${cause instanceof Error ? cause.message : 'unknown'}`));
  }

  /** A program's invitation that will not be retried (no sending server, or the last attempt failed): whoever manages programs is told, once per situation —
   * the run itself shows "Terminée" because the assignment exists, so without this nobody would learn that people never received their link. */
  private async tellAdministrators(job: InviteJob, reason: string | null) {
    const [row] = await this.database.client.select({ programId: trainingAssignments.programId, attempts: trainingAssignments.inviteAttempts }).from(trainingAssignments).where(eq(trainingAssignments.id, job.assignmentId));
    if (!row?.programId) return;
    if (row.attempts < 3 && reason !== NO_TRANSPORT_REASON) return; // a retry is still coming
    const [program] = await this.database.client.select({ name: awarenessPrograms.name }).from(awarenessPrograms).where(eq(awarenessPrograms.id, row.programId));
    await this.notifications.notifyUsersWithPermission(job.organizationId, 'programs.activate', {
      type: 'PROGRAM_RUN_FAILED',
      title: `Programme « ${program?.name ?? 'formation'} » : des e-mails n’ont pas pu être envoyés`,
      body: (reason ?? 'Envoi impossible.').slice(0, 200),
      link: `/programs/${row.programId}`,
      groupKey: groupKeys.programInvites(row.programId),
      regroupBody: '{count} e-mails d’invitation n’ont pas pu être envoyés. Transmettez les liens manuellement ou corrigez l’envoi (Paramètres → E-mail).',
    });
  }
}
