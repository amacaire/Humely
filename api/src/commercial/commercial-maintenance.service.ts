import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { and, eq, gt, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { entitlementGrants, organizations } from '../db/schema';
import { groupKeys } from '../notifications/notification-rules';
import { NotificationsService } from '../notifications/notifications.service';
import { COMMERCIAL_RULES } from './catalog';
import { EntitlementsService } from './entitlements.service';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The daily commercial upkeep, in the application (no e-mail): the seat cap is recomputed for organisations whose inputs changed on their own (an exception
 * that expired, a trial that ended), and the people who manage the subscription are told, once per day-step, that the free trial is about to end.
 * Nothing here ever charges anyone: a payment only starts when the owner completes a checkout.
 */
@Injectable()
export class CommercialMaintenanceService {
  private readonly logger = new Logger(CommercialMaintenanceService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly entitlements: EntitlementsService,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron('20 4 * * *')
  async run(now: Date = new Date()) {
    if (!this.database.enabled) return;
    try {
      await this.resyncChanged(now);
      await this.noticeEndingTrials(now);
    } catch (error) {
      this.logger.error(`Commercial maintenance failed: ${error instanceof Error ? error.message : error}`);
    }
  }

  /** Organisations with an exception that started or ended in the last 2 days, and trials that ended in the last 2 days: their materialised seat cap may be stale. */
  async resyncChanged(now: Date): Promise<number> {
    const since = new Date(now.getTime() - 2 * DAY_MS);
    const ids = new Set<string>();
    const grants = await this.database.client
      .select({ id: entitlementGrants.organizationId })
      .from(entitlementGrants)
      .where(or(and(gt(entitlementGrants.expiresAt, since), lt(entitlementGrants.expiresAt, now)), gt(entitlementGrants.startsAt, since), gt(entitlementGrants.revokedAt, since)));
    for (const g of grants) ids.add(g.id);
    const trials = await this.database.client.select({ id: organizations.id }).from(organizations).where(and(isNotNull(organizations.trialEndsAt), gt(organizations.trialEndsAt, since), lt(organizations.trialEndsAt, now)));
    for (const t of trials) ids.add(t.id);
    for (const id of ids) await this.entitlements.sync(id);
    return ids.size;
  }

  /** "Your trial ends in N days": for N in COMMERCIAL_RULES.trialReminderDays, to those who manage the subscription, only while nothing is paid. */
  async noticeEndingTrials(now: Date): Promise<number> {
    let sent = 0;
    for (const days of COMMERCIAL_RULES.trialReminderDays) {
      const from = new Date(now.getTime() + (days - 1) * DAY_MS);
      const to = new Date(now.getTime() + days * DAY_MS);
      const orgs = await this.database.client
        .select({ id: organizations.id, trialEndsAt: organizations.trialEndsAt })
        .from(organizations)
        .where(and(
          gt(organizations.trialEndsAt, from), lt(organizations.trialEndsAt, to), eq(organizations.status, 'ACTIVE'), eq(organizations.billingMode, 'DIRECT'),
          or(isNull(organizations.subscriptionStatus), sql`${organizations.subscriptionStatus} not in ('active','trialing')`),
        ));
      for (const org of orgs) {
        await this.notifications.notifyUsersWithPermission(org.id, 'organization.settings.manage', {
          type: 'TRIAL_ENDING',
          title: days === 1 ? 'Votre essai gratuit se termine demain' : `Votre essai gratuit se termine dans ${days} jours`,
          body: 'Choisissez une offre pour continuer à utiliser Humely. Aucun paiement n’est déclenché automatiquement : sans abonnement, l’accès aux produits s’arrête à la fin de l’essai.',
          link: '/settings/organization/subscription',
          groupKey: groupKeys.trialEnding(org.id, days),
        });
        sent += 1;
      }
    }
    return sent;
  }
}
