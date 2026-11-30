import { CourseFileService } from '../training/course-file.service';
import { Injectable, NotFoundException } from '@nestjs/common';
import { eq, isNotNull } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../common/app-exception';
import { BillingService } from '../billing/billing.service';
import { DELETION_GRACE_PERIOD_DAYS, computeScheduledDeletionAt } from './deletion-schedule';
import { SecurityAlertsService } from './security-alerts.service';
import {
  organizations,
  organizationMembers,
  users,
  trainingAssignments,
  trainingVersions,
  trainingModules,
  auditLogs,
  campaignEvents,
  campaigns,
  realPhishingReports,
  employees,
  awarenessPrograms,
  groups,
  importJobs,
  scenarios,
  emailTemplates,
  pageTemplates,
  knowledgeBaseArticles,
  smtpConfigs,
  customRoles,
  emailDomains,
} from '../db/schema';

export { DELETION_GRACE_PERIOD_DAYS };

export type DeletionStatus = { requestedAt: string; requestedBy: string | null; scheduledDeletionAt: string };

/**
 * Self-service initiation of an organization's "right to erasure" (see schema.ts's own comment on
 * organizations.deletionRequestedAt), plus the actual irreversible deletion. The request and its
 * cancellation are real and immediate; the deletion itself is carried out BY THE PLATFORM, with nobody
 * to approve it, once the 30-day grace period has elapsed — OrganizationDeletionSchedulerService brings the
 * moment, every night (on in production, opt-in elsewhere: see deletion-schedule.ts autoDeletionEnabled);
 * a platform admin may still run a real request early from the console (executeDeletion). What stops a
 * mistaken or malicious request is the period itself: the owner can cancel, every manager is told when
 * it is asked and again 7 days and 1 day before it runs.
 *
 * executeDeletion's exact table order was derived empirically against a real, data-rich organization in
 * this project's own dev database (every foreign key from `organizations` enumerated via Postgres's own
 * `pg_constraint` catalog, then the delete sequence tried and corrected against real FK-violation errors
 * until it succeeded cleanly) — not guessed from reading the schema file. Two things that order depends on
 * and must stay true if the schema changes:
 *  - `scenarios`/`training_modules` each hold a nullable, non-cascading pointer to their own
 *    draft/published version row (a circular reference with scenario_versions/training_versions) — nulled
 *    out first, or deleting those rows is blocked by the very row that's about to cascade away.
 *  - A `users` row is NOT 1:1 with one organization: a multi-org (cabinet/reseller) account keeps existing
 *    with its organizationId re-pointed to another organization it still belongs to; only a user whose
 *    *only* membership was this organization is actually deleted. Deleting unconditionally here would break
 *    that user's access to every other organization they manage.
 */
@Injectable()
export class OrganizationDeletionService {
  constructor(
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
    private readonly alerts: SecurityAlertsService,
    private readonly billing: BillingService,
    private readonly courseFiles: CourseFileService,
  ) {}

  async getStatus(organizationId: string): Promise<DeletionStatus | null> {
    const [organization] = await this.database.client
      .select({ deletionRequestedAt: organizations.deletionRequestedAt, deletionRequestedBy: organizations.deletionRequestedBy })
      .from(organizations)
      .where(eq(organizations.id, organizationId));
    if (!organization?.deletionRequestedAt) return null;
    return {
      requestedAt: organization.deletionRequestedAt.toISOString(),
      requestedBy: organization.deletionRequestedBy,
      scheduledDeletionAt: computeScheduledDeletionAt(organization.deletionRequestedAt).toISOString(),
    };
  }

  async requestDeletion(organizationId: string, userId: string, actorEmail: string): Promise<DeletionStatus> {
    const requestedAt = new Date();
    await this.database.client.update(organizations).set({ deletionRequestedAt: requestedAt, deletionRequestedBy: userId }).where(eq(organizations.id, organizationId));
    await this.audit.record({ organizationId, actorEmail, action: 'ORGANIZATION_DELETION_REQUESTED', resourceType: 'organization', resourceId: organizationId });
    // Everyone who manages the organisation learns it at once, in the app AND by e-mail (a session left open is no excuse):
    // a mistaken or malicious request is caught during the grace period.
    const scheduled = computeScheduledDeletionAt(requestedAt);
    await this.alerts.alert(organizationId, {
      audience: 'MANAGERS', type: 'ORGANIZATION_DELETION', actorEmail, link: '/settings/organization/data',
      title: 'Suppression de l’organisation demandée',
      lines: [`Toutes les données de l’organisation seront supprimées automatiquement dans la nuit qui suit le ${scheduled.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })}.`, 'Un propriétaire peut annuler la demande d’ici là, depuis Paramètres → Données & confidentialité.'],
    });
    return { requestedAt: requestedAt.toISOString(), requestedBy: userId, scheduledDeletionAt: computeScheduledDeletionAt(requestedAt).toISOString() };
  }

  async cancelDeletion(organizationId: string, actorEmail: string): Promise<void> {
    await this.database.client.update(organizations).set({ deletionRequestedAt: null, deletionRequestedBy: null }).where(eq(organizations.id, organizationId));
    await this.audit.record({ organizationId, actorEmail, action: 'ORGANIZATION_DELETION_CANCELLED', resourceType: 'organization', resourceId: organizationId });
    await this.alerts.alert(organizationId, {
      audience: 'MANAGERS', type: 'ORGANIZATION_DELETION', actorEmail, link: '/settings/organization/data',
      title: 'Suppression de l’organisation annulée',
      lines: ['La demande de suppression a été annulée : aucune donnée ne sera supprimée.'],
    });
  }

  /** Every organization with a pending request — the queue a platform admin works from. */
  async listPending() {
    const rows = await this.database.client
      .select({ id: organizations.id, name: organizations.name, deletionRequestedAt: organizations.deletionRequestedAt, deletionRequestedBy: organizations.deletionRequestedBy })
      .from(organizations)
      .where(isNotNull(organizations.deletionRequestedAt));
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      requestedAt: row.deletionRequestedAt!.toISOString(),
      requestedBy: row.deletionRequestedBy,
      scheduledDeletionAt: computeScheduledDeletionAt(row.deletionRequestedAt!).toISOString(),
    }));
  }

  /**
   * The actual, irreversible deletion. Refuses unless a deletion request exists — an admin can act on a
   * real request early (no hard wait for the grace period to elapse; the period exists to give the
   * requester time to cancel, not to gate the admin), but can never delete an organization that never
   * asked. See this class's own doc comment for why the table order is exactly this.
   */
  async executeDeletion(organizationId: string, actorEmail: string): Promise<void> {
    const [organization] = await this.database.client.select({ name: organizations.name, deletionRequestedAt: organizations.deletionRequestedAt }).from(organizations).where(eq(organizations.id, organizationId));
    if (!organization) throw new NotFoundException('Organisation introuvable.');
    if (!organization.deletionRequestedAt) {
      throw new AppException('NO_DELETION_REQUEST', 'Aucune demande de suppression n’a été faite pour cette organisation.', 409);
    }

    // The subscription is cancelled BEFORE anything is erased: a customer must never go on being billed for an organisation whose data is
    // gone. If Stripe cannot be reached (or is not configured while a subscription exists) the deletion stops here, nothing is lost, and it
    // can be run again. The Stripe customer record is kept (invoices have their own legal retention) — only the subscription ends.
    const billing = await this.billing.cancelSubscriptionForErasure(organizationId);
    if (billing.cancelled) {
      await this.audit.record({ organizationId, actorEmail, action: 'BILLING_SUBSCRIPTION_CANCELLED_FOR_DELETION', resourceType: 'organization', resourceId: organizationId, metadata: { subscriptionId: billing.subscriptionId } });
    }

    await this.database.client.transaction(async (tx) => {
      // The organisation's own row is locked FIRST. Anything that writes a row pointing at it (an audit entry from a background job that the
      // last sign-in started, a risk run…) needs a KEY SHARE lock on that row: it now WAITS for this transaction instead of slipping a row in
      // between "audit rows deleted" and "organisation deleted" — which used to fail the final delete on a foreign key (2 erasures in 228) and
      // roll everything back. Once we commit, such a late writer simply finds no organisation and fails on its own.
      await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, organizationId)).for('update');
      // A request cancelled while this ran (the owner changed their mind in the last minute, or the nightly pass started just as they did) must win: checked again under the lock.
      const [stillRequested] = await tx.select({ requestedAt: organizations.deletionRequestedAt }).from(organizations).where(eq(organizations.id, organizationId));
      if (!stillRequested?.requestedAt) throw new AppException('NO_DELETION_REQUEST', 'La demande de suppression a été annulée : rien n’a été supprimé.', 409);
      // Break the two circular self-references before anything else.
      await tx.update(scenarios).set({ draftVersionId: null, publishedVersionId: null }).where(eq(scenarios.organizationId, organizationId));
      await tx.update(trainingModules).set({ draftVersionId: null, publishedVersionId: null }).where(eq(trainingModules.organizationId, organizationId));

      // Verified order — see the class doc comment. scenario_versions/training_versions-for-modules/
      // training_attempts/campaign_recipients/awareness_program_runs and every `onDelete: 'cascade'` table
      // (gamification, risk, learning, notifications, league, Microsoft integration, knowledge base…) are
      // never touched directly: they cascade automatically from the rows deleted here.
      await tx.delete(trainingAssignments).where(eq(trainingAssignments.organizationId, organizationId));
      await tx.delete(trainingVersions).where(eq(trainingVersions.organizationId, organizationId));
      await tx.delete(auditLogs).where(eq(auditLogs.organizationId, organizationId));
      await tx.delete(campaignEvents).where(eq(campaignEvents.organizationId, organizationId));
      await tx.delete(campaigns).where(eq(campaigns.organizationId, organizationId));
      await tx.delete(realPhishingReports).where(eq(realPhishingReports.organizationId, organizationId));
      await tx.delete(employees).where(eq(employees.organizationId, organizationId));
      await tx.delete(awarenessPrograms).where(eq(awarenessPrograms.organizationId, organizationId));
      await tx.delete(groups).where(eq(groups.organizationId, organizationId));
      await tx.delete(importJobs).where(eq(importJobs.organizationId, organizationId));
      await tx.delete(scenarios).where(eq(scenarios.organizationId, organizationId));
      await tx.delete(trainingModules).where(eq(trainingModules.organizationId, organizationId));
      await tx.delete(emailTemplates).where(eq(emailTemplates.organizationId, organizationId));
      await tx.delete(pageTemplates).where(eq(pageTemplates.organizationId, organizationId));
      // `created_by` points at a user without a cascade: left to the final cascade, an article written by one of the organisation's own users made the user deletion below fail.
      await tx.delete(knowledgeBaseArticles).where(eq(knowledgeBaseArticles.organizationId, organizationId));
      await tx.delete(smtpConfigs).where(eq(smtpConfigs.organizationId, organizationId));
      await tx.delete(emailDomains).where(eq(emailDomains.organizationId, organizationId));

      // organization_members for THIS organization only, before touching any user — a multi-org account's
      // membership in its OTHER organizations must survive untouched.
      await tx.delete(organizationMembers).where(eq(organizationMembers.organizationId, organizationId));
      // Custom roles have no cascade towards the organization: left behind, they made the final delete fail for any organization that had one.
      await tx.delete(customRoles).where(eq(customRoles.organizationId, organizationId));

      // A user whose home organizationId is this one, but who is NOT a member of this organization (we
      // just deleted that row) — delete only if they have no OTHER organization left; otherwise re-home
      // them to one they still belong to, so a multi-org account never silently loses access everywhere.
      const homeUsers = await tx.select({ id: users.id }).from(users).where(eq(users.organizationId, organizationId));
      for (const user of homeUsers) {
        const [otherMembership] = await tx.select({ organizationId: organizationMembers.organizationId }).from(organizationMembers).where(eq(organizationMembers.userId, user.id)).limit(1);
        if (otherMembership) {
          await tx.update(users).set({ organizationId: otherMembership.organizationId }).where(eq(users.id, user.id));
        } else {
          await tx.delete(users).where(eq(users.id, user.id));
        }
      }

      // Every remaining table referencing this organization is `onDelete: 'cascade'` — this one statement
      // removes everything else.
      await tx.delete(organizations).where(eq(organizations.id, organizationId));
    });

    // The documents and videos of its courses (private storage, outside the database) go with it: erasure covers the files too. After the commit,
    // so a failed transaction never costs files; a failure here is logged by the caller's error path but cannot bring the organisation back.
    await this.courseFiles.eraseOrganizationFiles(organizationId);

    // The organization no longer exists, so this is deliberately not tenant-scoped (organizationId: null) —
    // the one durable, platform-level record that it ever existed and was deleted, and by whom.
    await this.audit.record({
      organizationId: null,
      actorEmail,
      action: 'ORGANIZATION_DELETED',
      resourceType: 'organization',
      resourceId: organizationId,
      metadata: { name: organization.name, requestedAt: organization.deletionRequestedAt.toISOString(), subscriptionCancelled: billing.cancelled, automatic: actorEmail.startsWith('system@') },
    });
  }
}
