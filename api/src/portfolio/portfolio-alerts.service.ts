import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { organizationMembers, organizations, portfolioAlertEvents, portfolioAlertRules, portfolioDigestPreferences, users } from '../db/schema';
import { EmailService } from '../campaigns/email.service';
import { getZonedParts } from '../common/zoned-time';
import { appBaseUrl } from '../training/course-invite.service';
import { MAX_RULES_PER_ACCOUNT, KIND_SPECS, cleanRule, evaluateRule, reconcile, renderDailyDigest, worthSending, type AlertClient, type AlertKind, type Match } from './portfolio-alerts';
import { PortfolioReportService } from './portfolio-report.service';
import { PortfolioService } from './portfolio.service';

const TIME_ZONE = 'Europe/Paris';
const DAILY_HOUR = 8;
const ADMIN_SIGNALS_ROLES = new Set(['OWNER', 'ADMIN']);

/**
 * Custom alerts across the clients of a reseller, and the daily summary. A rule is evaluated on what the person may already SEE: a risk figure only for a
 * client where they have `risk.view`, a commercial or operational signal only for a client they manage. A client they may not read is not "fine" — it is not
 * looked at, and an open alert about it stays as it was. Alerts are told once (in the next daily summary); one that clears and comes back is told again.
 */
@Injectable()
export class PortfolioAlertsService {
  private readonly logger = new Logger(PortfolioAlertsService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly portfolio: PortfolioService,
    private readonly reports: PortfolioReportService,
    private readonly email: EmailService,
  ) {}

  // ── Rules ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

  async rules(userId: string) {
    const rows = await this.database.client.select().from(portfolioAlertRules).where(eq(portfolioAlertRules.userId, userId)).orderBy(portfolioAlertRules.createdAt);
    return rows.map((r) => ({ id: r.id, kind: r.kind as AlertKind, label: KIND_SPECS[r.kind as AlertKind]?.label ?? r.kind, unit: KIND_SPECS[r.kind as AlertKind]?.unit ?? null, threshold: r.threshold, tag: r.tag, enabled: r.enabled }));
  }

  async createRule(userId: string, input: { kind: unknown; threshold?: unknown; tag?: unknown }) {
    const cleaned = cleanRule(input);
    if (!cleaned.ok) throw new BadRequestException(cleaned.error);
    const existing = await this.database.client.select({ id: portfolioAlertRules.id }).from(portfolioAlertRules).where(eq(portfolioAlertRules.userId, userId));
    if (existing.length >= MAX_RULES_PER_ACCOUNT) throw new ConflictException(`Au plus ${MAX_RULES_PER_ACCOUNT} règles d’alerte.`);
    const [row] = await this.database.client.insert(portfolioAlertRules).values({ userId, ...cleaned.rule }).returning();
    return (await this.rules(userId)).find((r) => r.id === row.id);
  }

  async setRuleEnabled(userId: string, id: string, enabled: boolean) {
    const [row] = await this.database.client.update(portfolioAlertRules).set({ enabled }).where(and(eq(portfolioAlertRules.id, id), eq(portfolioAlertRules.userId, userId))).returning({ id: portfolioAlertRules.id });
    if (!row) throw new NotFoundException('Règle introuvable.');
    return (await this.rules(userId)).find((r) => r.id === id);
  }

  async deleteRule(userId: string, id: string) {
    const [row] = await this.database.client.delete(portfolioAlertRules).where(and(eq(portfolioAlertRules.id, id), eq(portfolioAlertRules.userId, userId))).returning({ id: portfolioAlertRules.id });
    if (!row) throw new NotFoundException('Règle introuvable.');
    return { deleted: true };
  }

  // ── Evaluating ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

  /** Reads the portfolio and brings the alerts up to date. Returns what changed. */
  async evaluate(userId: string): Promise<{ created: number; resolved: number; open: number }> {
    // A rule put on hold watches nothing: what it raised is no longer an alert in progress (and is not told in the daily summary). If it is resumed, the next
    // evaluation raises what still holds — told again, like any alert that clears and comes back.
    const paused = await this.database.client.select({ id: portfolioAlertRules.id }).from(portfolioAlertRules).where(and(eq(portfolioAlertRules.userId, userId), eq(portfolioAlertRules.enabled, false)));
    let pausedResolved = 0;
    if (paused.length > 0) {
      const closed = await this.database.client.update(portfolioAlertEvents).set({ resolvedAt: new Date() })
        .where(and(eq(portfolioAlertEvents.userId, userId), inArray(portfolioAlertEvents.ruleId, paused.map((r) => r.id)), isNull(portfolioAlertEvents.resolvedAt))).returning({ id: portfolioAlertEvents.id });
      pausedResolved = closed.length;
    }
    const rules = (await this.database.client.select().from(portfolioAlertRules).where(and(eq(portfolioAlertRules.userId, userId), eq(portfolioAlertRules.enabled, true))));
    if (rules.length === 0) return { created: 0, resolved: pausedResolved, open: 0 };
    const items = await this.portfolio.items(userId);
    const { rows } = await this.reports.scope(userId, undefined, 'view');
    const rowOf = new Map(rows.map((r) => [r.organizationId, r]));

    const matches: Match[] = [];
    const evaluated: Array<{ ruleId: string; organizationId: string }> = [];
    for (const rule of rules) {
      const kind = rule.kind as AlertKind;
      const spec = KIND_SPECS[kind];
      if (!spec) continue;
      for (const item of items) {
        // Looked at only where the person may read what the rule is about.
        const readable = spec.needs === 'risk' ? rowOf.has(item.id) : ADMIN_SIGNALS_ROLES.has(item.role);
        if (!readable) continue;
        evaluated.push({ ruleId: rule.id, organizationId: item.id });
        const client: AlertClient = { id: item.id, name: item.name, status: item.status, tags: item.tags, row: rowOf.get(item.id) ?? null, signalCodes: item.attention.map((a) => a.code) };
        const result = evaluateRule({ kind, threshold: rule.threshold, tag: rule.tag }, client);
        if (result?.match) matches.push({ ruleId: rule.id, organizationId: item.id, severity: result.severity, message: result.message });
      }
    }

    const existing = await this.database.client.select().from(portfolioAlertEvents).where(eq(portfolioAlertEvents.userId, userId));
    const plan = reconcile(existing.map((e) => ({ ruleId: e.ruleId, organizationId: e.organizationId, resolvedAt: e.resolvedAt })), matches, evaluated);
    const now = new Date();
    for (const m of plan.create) {
      await this.database.client.insert(portfolioAlertEvents).values({ userId, ruleId: m.ruleId, organizationId: m.organizationId, severity: m.severity, message: m.message })
        .onConflictDoUpdate({ target: [portfolioAlertEvents.ruleId, portfolioAlertEvents.organizationId], set: { severity: m.severity, message: m.message, firstSeenAt: now, lastSeenAt: now, resolvedAt: null, notifiedAt: null } });
    }
    for (const m of plan.refresh) await this.database.client.update(portfolioAlertEvents).set({ message: m.message, severity: m.severity, lastSeenAt: now }).where(and(eq(portfolioAlertEvents.ruleId, m.ruleId), eq(portfolioAlertEvents.organizationId, m.organizationId)));
    for (const e of plan.resolve) await this.database.client.update(portfolioAlertEvents).set({ resolvedAt: now }).where(and(eq(portfolioAlertEvents.ruleId, e.ruleId), eq(portfolioAlertEvents.organizationId, e.organizationId)));
    return { created: plan.create.length, resolved: plan.resolve.length + pausedResolved, open: plan.create.length + plan.refresh.length };
  }

  /** The open alerts, the most severe and the newest first. Only for the clients the person still belongs to. */
  async open(userId: string) {
    const rows = await this.database.client
      .select({ id: portfolioAlertEvents.id, ruleId: portfolioAlertEvents.ruleId, organizationId: portfolioAlertEvents.organizationId, name: organizations.name, severity: portfolioAlertEvents.severity, message: portfolioAlertEvents.message, firstSeenAt: portfolioAlertEvents.firstSeenAt, notifiedAt: portfolioAlertEvents.notifiedAt })
      .from(portfolioAlertEvents).innerJoin(organizations, eq(organizations.id, portfolioAlertEvents.organizationId))
      // Only clients the person still belongs to: an alert about an organisation they left is no longer theirs to read.
      .innerJoin(organizationMembers, and(eq(organizationMembers.organizationId, portfolioAlertEvents.organizationId), eq(organizationMembers.userId, userId), eq(organizationMembers.status, 'ACTIVE')))
      .where(and(eq(portfolioAlertEvents.userId, userId), isNull(portfolioAlertEvents.resolvedAt))).orderBy(desc(portfolioAlertEvents.firstSeenAt)).limit(200);
    const order: Record<string, number> = { critical: 0, warning: 1, info: 2 };
    return rows.sort((a, b) => (order[a.severity] ?? 3) - (order[b.severity] ?? 3) || b.firstSeenAt.getTime() - a.firstSeenAt.getTime())
      .map((r) => ({ id: r.id, ruleId: r.ruleId, organizationId: r.organizationId, name: r.name, severity: r.severity, message: r.message, since: r.firstSeenAt.toISOString(), told: Boolean(r.notifiedAt) }));
  }

  // ── The daily summary ─────────────────────────────────────────────────────────────────────────────────────────────────────────

  async dailyPreference(userId: string) {
    const [p] = await this.database.client.select({ enabled: portfolioDigestPreferences.dailyEnabled, last: portfolioDigestPreferences.lastDailyDate }).from(portfolioDigestPreferences).where(eq(portfolioDigestPreferences.userId, userId));
    return { enabled: p?.enabled ?? false, lastSentDate: p?.last ?? null };
  }

  async setDaily(userId: string, enabled: boolean) {
    await this.database.client.insert(portfolioDigestPreferences).values({ userId, enabled: false, dailyEnabled: enabled, updatedAt: new Date() }).onConflictDoUpdate({ target: portfolioDigestPreferences.userId, set: { dailyEnabled: enabled, updatedAt: new Date() } });
    return this.dailyPreference(userId);
  }

  /** Sends the alerts not told yet to the person's own address, then marks them told. Nothing new → nothing sent (and it says so). */
  async sendDaily(userId: string, now: Date = new Date()): Promise<{ sent: boolean; reason?: 'NOTHING_NEW' | 'NOT_DELIVERED'; count: number }> {
    const [user] = await this.database.client.select({ email: users.email, firstName: users.firstName, active: users.isActive }).from(users).where(eq(users.id, userId));
    if (!user?.active) return { sent: false, reason: 'NOTHING_NEW', count: 0 };
    const open = await this.open(userId);
    const fresh = open.filter((a) => !a.told);
    if (!worthSending(fresh)) return { sent: false, reason: 'NOTHING_NEW', count: 0 };
    const mail = renderDailyDigest({ firstName: user.firstName ?? '', dateLabel: new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: TIME_ZONE }).format(now), fresh, openCount: open.length, url: `${appBaseUrl()}/organizations/alerts` });
    const result = await this.email.sendTransactional({ organizationId: null, to: user.email, subject: mail.subject, html: mail.html, text: mail.text });
    if (!result.delivered) return { sent: false, reason: 'NOT_DELIVERED', count: fresh.length };
    await this.database.client.update(portfolioAlertEvents).set({ notifiedAt: now }).where(inArray(portfolioAlertEvents.id, fresh.map((f) => f.id)));
    return { sent: true, count: fresh.length };
  }

  /** Every hour (:20): the alerts of everyone who has rules are brought up to date; at 08:00 Paris time the daily summary leaves, once a day, for those who asked. */
  @Cron('20 * * * *')
  async hourly(now = new Date()): Promise<void> {
    if (!this.database.enabled) return;
    const owners = await this.database.client.selectDistinct({ userId: portfolioAlertRules.userId }).from(portfolioAlertRules).where(eq(portfolioAlertRules.enabled, true));
    for (const { userId } of owners) await this.evaluate(userId).catch((e: Error) => this.logger.warn(`alerts evaluation (user=${userId}): ${e.message}`));
    const parts = getZonedParts(now, TIME_ZONE);
    if (parts.hour < DAILY_HOUR) return;
    const today = `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
    const due = await this.database.client.select({ userId: portfolioDigestPreferences.userId, last: portfolioDigestPreferences.lastDailyDate }).from(portfolioDigestPreferences).where(eq(portfolioDigestPreferences.dailyEnabled, true));
    for (const { userId } of due.filter((d) => d.last !== today)) {
      try {
        // Marked first: a crash after the send must not send the day twice.
        await this.database.client.update(portfolioDigestPreferences).set({ lastDailyDate: today }).where(eq(portfolioDigestPreferences.userId, userId));
        await this.sendDaily(userId, now);
      } catch (error) { this.logger.warn(`daily summary not sent (user=${userId}): ${(error as Error).message}`); }
    }
  }
}
