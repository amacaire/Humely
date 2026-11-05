import { BrandingService } from '../organizations/branding.service';
import { Injectable, Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { EmailService } from '../campaigns/email.service';
import { DatabaseService } from '../db/database.service';
import { trainingAssignments } from '../db/schema';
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

  constructor(private readonly database: DatabaseService, private readonly email: EmailService, private readonly branding: BrandingService) {}

  sender(organizationId: string) { return this.email.senderFor(organizationId); }

  /** What a person would receive — rendered with an example first name and link, for the assignment dialog's preview. */
  preview(data: Omit<CourseInviteData, 'firstName' | 'url'>) {
    return renderCourseInviteEmail({ ...data, firstName: 'Camille', url: `${appBaseUrl()}/cours/exemple-de-lien-personnel` });
  }

  /** Marks the jobs PENDING (awaited, so the caller's response is truthful), then delivers them in the background. */
  async dispatch(jobs: InviteJob[]) {
    if (jobs.length === 0) return;
    for (const job of jobs) await this.database.client.update(trainingAssignments).set({ inviteStatus: 'PENDING', inviteError: null }).where(eq(trainingAssignments.id, job.assignmentId));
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
  }
}
