import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { hiddenBy, minGroupSizes } from './risk-privacy-floor';
import { portfolioDigestPreferences, riskAggregateSnapshots, users } from '../db/schema';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../campaigns/email.service';
import { getZonedParts } from '../common/zoned-time';
import { CURRENT_MODEL } from '../risk/engine/config';
import { RISK_LEVEL_LABELS } from '../risk/engine/explain';
import { Canvas, type Column } from '../reports/pdf/canvas';
import { COLOR, MARGIN, PAGE, TYPE } from '../reports/pdf/theme';
import { appBaseUrl } from '../training/course-invite.service';
import { bulkAuditMetadata, cleanSelection, newBatchId } from './bulk-actions';
import { loadAccess } from './portfolio-access';
import { PortfolioService } from './portfolio.service';
import {
  STATUS_LABELS, TREND_LABELS, periodKey, previousPeriod, renderPortfolioDigest, reportCsv, reportSummary, rowFromSnapshot,
  type ReportCounts, type ReportRow,
} from './portfolio-report';
import { attentionQueue } from './portfolio-rules';
import { inScope } from './portfolio-scope';

const MODEL = CURRENT_MODEL.version;
/** The summary leaves on the 1st of the month, in Paris, from this hour (the previous month is over everywhere by then). */
const DIGEST_HOUR = 8;
const DIGEST_TIME_ZONE = 'Europe/Paris';
/** A preview e-mail "send me now" at most this often (ms): it is sent to the person's own address only, but it is still an e-mail. */
const SEND_NOW_COOLDOWN_MS = 60_000;

export type ReportScope = { rows: ReportRow[]; excluded: number };

/**
 * The consolidated report of a portfolio — the figures of every client on one page (screen, CSV, PDF) and, if the person asks for it, a summary
 * e-mail on the 1st of each month. It brings together what each client's own report already says; it computes nothing of its own.
 *
 * Who sees what: a client is IN the report only where the caller may see its risk figures (`risk.view` there) — and, to leave the app as a file,
 * may export reports (`reports.export` there). The others are counted ("N clients non repris") but never named, and their figures never read.
 * A file export writes one audit entry per client it contains, tied by a batch id.
 */
@Injectable()
export class PortfolioReportService {
  private readonly logger = new Logger(PortfolioReportService.name);
  private readonly lastSendNow = new Map<string, number>();

  constructor(
    private readonly database: DatabaseService,
    private readonly portfolio: PortfolioService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
  ) {}

  // ── The rows ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

  /**
   * One row per client of the selection (all the open clients when none is given) the caller may see. `purpose: 'export'` also requires the
   * right to export reports. A selection id the caller does not belong to counts as excluded, like a client they may not read.
   */
  async scope(userId: string, rawIds: unknown, purpose: 'view' | 'export', tag: string | null = null): Promise<ReportScope> {
    const { byId } = await loadAccess(this.database, userId);
    const items = new Map((await this.portfolio.items(userId)).map((i) => [i.id, i]));
    const asked = rawIds === undefined || rawIds === null ? null : cleanSelection(rawIds, 1000).ids;
    let wanted = asked ?? [...byId.values()].filter((a) => a.status !== 'ARCHIVED').map((a) => a.organizationId);
    // A tag narrows the caller's OWN clients (the tags are private to them); it grants nothing. An explicit list wins over it, as in every other portfolio route.
    if (tag && asked === null) wanted = wanted.filter((id) => { const i = items.get(id); return Boolean(i) && inScope(i!, { ids: null, tag }); });
    const allowed = wanted.filter((id) => {
      const a = byId.get(id);
      return a && a.permissions.has('risk.view') && (purpose === 'view' || a.permissions.has('reports.export'));
    });
    const excluded = wanted.length - allowed.length;
    if (allowed.length === 0) return { rows: [], excluded };

    // The latest organisation-level snapshot of each client (current model), in one query.
    const snapshots = await this.database.client
      .selectDistinctOn([riskAggregateSnapshots.organizationId], {
        organizationId: riskAggregateSnapshots.organizationId, score: riskAggregateSnapshots.score, riskLevel: riskAggregateSnapshots.riskLevel, trend: riskAggregateSnapshots.trend,
        change30d: riskAggregateSnapshots.change30d, change90d: riskAggregateSnapshots.change90d, coveragePercent: riskAggregateSnapshots.coveragePercent,
        suppressed: riskAggregateSnapshots.suppressed, rates: riskAggregateSnapshots.rates, calculatedOn: riskAggregateSnapshots.calculatedOn,
        userCount: riskAggregateSnapshots.userCount, measuredCount: riskAggregateSnapshots.measuredCount,
      })
      .from(riskAggregateSnapshots)
      .where(and(inArray(riskAggregateSnapshots.organizationId, allowed), eq(riskAggregateSnapshots.calculationVersion, MODEL), isNull(riskAggregateSnapshots.groupId)))
      .orderBy(riskAggregateSnapshots.organizationId, desc(riskAggregateSnapshots.calculatedOn));
    // Each client's own threshold, today's: a row calculated before it was raised (or before organisations were suppressed like groups) is hidden too.
    const floors = await minGroupSizes(this.database, snapshots.map((s) => s.organizationId));
    const protectedRows = snapshots.map((s) => (hiddenBy(s, floors.get(s.organizationId)) && !s.suppressed ? { ...s, suppressed: true } : s));
    const latest = new Map(protectedRows.map((s) => [s.organizationId, s]));
    const counts = await this.countsFor(protectedRows.filter((s) => !s.suppressed).map((s) => ({ organizationId: s.organizationId, day: s.calculatedOn })));

    const rows = allowed.map((id) => {
      const item = items.get(id)!;
      return rowFromSnapshot(
        { organizationId: id, name: item.name, status: item.status, commercialStatus: item.commercialStatus, subscription: item.subscription?.state ?? null, employees: item.employeeCount },
        latest.get(id) ?? null,
        counts.get(id) ?? null,
      );
    }).sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
    return { rows, excluded };
  }

  /**
   * The exact counts behind each client's 90-day rates, from the same employee rows its aggregate is computed from (active, not deleted — verified: the sums
   * reproduce the stored rates to the digit). Read as SUMS, never per person: nothing individual leaves this query. One query for all the clients, each at ITS
   * OWN latest calculation day (the portfolio never mixes a client's old numerator with its new denominator).
   */
  private async countsFor(pairs: Array<{ organizationId: string; day: string }>): Promise<Map<string, ReportCounts>> {
    if (pairs.length === 0) return new Map();
    const orgs = sql.join(pairs.map((p) => sql`${p.organizationId}::uuid`), sql`, `);
    const days = sql.join(pairs.map((p) => sql`${p.day}::date`), sql`, `);
    const result = await this.database.client.execute(sql`
      select s.organization_id as org,
        coalesce(sum((s.features->>'exposures90')::numeric), 0)::float8 as exposures,
        coalesce(sum((s.features->>'clicks90')::numeric), 0)::float8 as clicks,
        coalesce(sum((s.features->>'reported90')::numeric), 0)::float8 as reported,
        coalesce(sum((s.features->>'trainingAssigned')::numeric), 0)::float8 as assigned,
        coalesce(sum((s.features->>'trainingCompleted')::numeric), 0)::float8 as completed
      from risk_snapshots s
      join employees e on e.id = s.employee_id
      join unnest(array[${orgs}], array[${days}]) as l(org, day) on l.org = s.organization_id and l.day = s.calculated_on
      where s.calculation_version = ${MODEL} and e.deleted_at is null and e.status = 'ACTIVE'
      group by s.organization_id`);
    const rows = result as unknown as Array<{ org: string; exposures: number; clicks: number; reported: number; assigned: number; completed: number }>;
    return new Map(rows.map((r) => [r.org, { exposures: r.exposures, clicks: r.clicks, reported: r.reported, trainingAssigned: r.assigned, trainingCompleted: r.completed }]));
  }

  /** The report as the screen shows it: rows, the figures at its head, and how many clients are left out. */
  async overview(userId: string, rawIds: unknown, tag: string | null = null) {
    const { rows, excluded } = await this.scope(userId, rawIds, 'view', tag);
    return { rows, excluded, summary: reportSummary(rows), generatedAt: new Date().toISOString() };
  }

  // ── Files ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

  /** One audit entry per client in the file: exporting a client's figures is an event of THAT client's history. */
  private async recordExport(actorEmail: string, rows: ReportRow[], format: 'csv' | 'pdf') {
    const batchId = newBatchId();
    for (const row of rows) {
      try {
        await this.audit.record({ organizationId: row.organizationId, actorEmail, action: 'PORTFOLIO_BULK_EXPORT', resourceType: 'portfolio_batch', resourceId: batchId, metadata: bulkAuditMetadata(batchId, 'EXPORT', { outcome: 'OK', message: `Chiffres exportés (${format.toUpperCase()}) dans un rapport consolidé.` }, { format }) });
      } catch (error) {
        this.logger.warn(`export audit entry not written (org=${row.organizationId}): ${(error as Error).message}`);
      }
    }
    return batchId;
  }

  async csv(userId: string, actorEmail: string, rawIds: unknown, tag: string | null = null): Promise<{ body: string; fileName: string; count: number; excluded: number }> {
    const { rows, excluded } = await this.scope(userId, rawIds, 'export', tag);
    await this.recordExport(actorEmail, rows, 'csv');
    return { body: reportCsv(rows), fileName: `portefeuille-${new Date().toISOString().slice(0, 10)}.csv`, count: rows.length, excluded };
  }

  async pdf(userId: string, actorEmail: string, rawIds: unknown, tag: string | null = null): Promise<{ body: Buffer; fileName: string; count: number; excluded: number }> {
    const { rows, excluded } = await this.scope(userId, rawIds, 'export', tag);
    await this.recordExport(actorEmail, rows, 'pdf');
    return { body: await this.renderPdf(rows, excluded), fileName: `portefeuille-${new Date().toISOString().slice(0, 10)}.pdf`, count: rows.length, excluded };
  }

  private async renderPdf(rows: ReportRow[], excluded: number): Promise<Buffer> {
    const generatedAt = new Date();
    const summary = reportSummary(rows);
    const c = new Canvas({ title: 'Rapport consolidé du portefeuille', subject: 'Humely — portefeuille', generatedAt });
    c.addPage();
    c.font('sansSemi', TYPE.label);
    c.textAt('HUMELY · PORTEFEUILLE', MARGIN.left, 56, { characterSpacing: 2.4, lineBreak: false, color: COLOR.brand });
    c.font('serifBold', 22);
    c.textAt('Rapport consolidé', MARGIN.left, MARGIN.top - 12, { color: COLOR.ink, lineBreak: false });
    c.y = MARGIN.top + 24;
    c.font('sans', TYPE.small);
    c.paragraph(`${new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: DIGEST_TIME_ZONE }).format(generatedAt)} · ${summary.clients} client${summary.clients > 1 ? 's' : ''}, dont ${summary.measured} mesuré${summary.measured > 1 ? 's' : ''}. Chaque chiffre vient du dernier calcul de risque du client ; un score plus bas est meilleur.`, { size: TYPE.small, color: COLOR.muted, gap: 12 });
    const dash = (v: number | null, suffix = '') => (v === null ? '—' : `${v}${suffix}`);
    c.facts([
      ['Score moyen (un client = une voix)', summary.averageScore === null ? '—' : `${summary.averageScore} / 100`],
      ['Taux de clic (90 j)', dash(summary.totals.clickRate, ' %')],
      ['Taux de signalement (90 j)', dash(summary.totals.reportRate, ' %')],
      ['Formations terminées', dash(summary.totals.trainingRate, ' %')],
      ['Évolution', `${summary.improving} en amélioration · ${summary.deteriorating} en dégradation`],
    ], { labelWidth: 150 });
    if (excluded > 0) c.note(`${excluded} client${excluded > 1 ? 's' : ''} non repris : vos droits n’y permettent pas d’exporter les rapports.`, 'attention', { slim: true });
    c.y += 10;

    const columns: Column[] = [
      { label: 'Client', width: 0.28 }, { label: 'Statut', width: 0.1 }, { label: 'Score', width: 0.07, align: 'right' }, { label: 'Niveau', width: 0.11 },
      { label: 'Tendance', width: 0.14 }, { label: 'Δ 30 j', width: 0.07, align: 'right' }, { label: 'Clic', width: 0.07, align: 'right' }, { label: 'Signal.', width: 0.08, align: 'right' }, { label: 'Form.', width: 0.08, align: 'right' },
    ];
    const pct = (v: number | null) => (v === null ? '—' : `${v} %`);
    const table = rows.map((r) => [
      { text: r.name, bold: true }, STATUS_LABELS[r.status], r.score === null ? '—' : String(r.score),
      r.level && r.level in RISK_LEVEL_LABELS ? RISK_LEVEL_LABELS[r.level as keyof typeof RISK_LEVEL_LABELS] : '—', r.trend ? TREND_LABELS[r.trend] : '—',
      r.change30d === null ? '—' : r.change30d > 0 ? `+${r.change30d}` : String(r.change30d), pct(r.clickRate), pct(r.reportRate), pct(r.trainingRate),
    ]);
    if (table.length > 0) c.table(columns, table, { caption: 'Δ 30 j : points de risque gagnés (+) ou perdus (−) en 30 jours. Clic et signalement : sur 90 jours. « — » : pas de chiffre (trop peu de personnes ou aucune donnée).' });
    else c.note('Aucun client à reprendre dans ce rapport.', 'neutral');

    // A small footer on every page.
    const range = c.doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      c.doc.switchToPage(i);
      c.font('sans', TYPE.caption);
      c.textAt(`Humely · rapport consolidé du portefeuille · page ${i - range.start + 1}/${range.count}`, MARGIN.left, PAGE.height - 44, { color: COLOR.faint, lineBreak: false });
    }
    return c.end();
  }

  // ── The monthly summary e-mail ───────────────────────────────────────────────────────────────────────────────────────────────────

  async digestPreference(userId: string) {
    const [row] = await this.database.client.select({ enabled: portfolioDigestPreferences.enabled, lastSentPeriod: portfolioDigestPreferences.lastSentPeriod }).from(portfolioDigestPreferences).where(eq(portfolioDigestPreferences.userId, userId));
    return { enabled: row?.enabled ?? false, lastSentPeriod: row?.lastSentPeriod ?? null };
  }

  /** Opt in or out. Off by default: nobody receives a summary they did not ask for. Turning it on does not send anything now. */
  async setDigest(userId: string, enabled: boolean) {
    await this.database.client
      .insert(portfolioDigestPreferences)
      .values({ userId, enabled, updatedAt: new Date() })
      .onConflictDoUpdate({ target: portfolioDigestPreferences.userId, set: { enabled, updatedAt: new Date() } });
    return this.digestPreference(userId);
  }

  /** Builds and sends the summary to the person's own address (platform sender, never a client's SMTP: it speaks of several clients). */
  private async sendDigestTo(user: { id: string; email: string; firstName: string | null }, periodLabel: string): Promise<boolean> {
    const { rows, excluded } = await this.scope(user.id, undefined, 'view');
    const active = rows.filter((r) => r.status === 'ACTIVE');
    const queue = attentionQueue(await this.portfolio.items(user.id), 8).map((i) => ({ name: i.name, reasons: i.attention.map((a) => a.label) }));
    const mail = renderPortfolioDigest({ firstName: user.firstName ?? '', periodLabel, summary: reportSummary(active), attention: queue, excluded, url: `${appBaseUrl()}/organizations` });
    const result = await this.email.sendTransactional({ organizationId: null, to: user.email, subject: mail.subject, html: mail.html, text: mail.text });
    return result.delivered;
  }

  /** "M'envoyer le résumé maintenant": to the person's own address only, at most once a minute. */
  async sendNow(userId: string): Promise<{ sent: boolean; reason?: 'TOO_SOON' | 'NOT_DELIVERED' }> {
    const last = this.lastSendNow.get(userId) ?? 0;
    if (Date.now() - last < SEND_NOW_COOLDOWN_MS) return { sent: false, reason: 'TOO_SOON' };
    this.lastSendNow.set(userId, Date.now());
    const [user] = await this.database.client.select({ id: users.id, email: users.email, firstName: users.firstName }).from(users).where(eq(users.id, userId));
    const today = getZonedParts(new Date(), DIGEST_TIME_ZONE);
    const delivered = await this.sendDigestTo(user, previousPeriod(today).label);
    return delivered ? { sent: true } : { sent: false, reason: 'NOT_DELIVERED' };
  }

  /** The 1st of each month, Paris time, from 08:00: one summary per opted-in person, once per month (`lastSentPeriod`). */
  @Cron('15 * * * *')
  async sendMonthlyDigests(now = new Date()) {
    if (!this.database.enabled) return;
    const today = getZonedParts(now, DIGEST_TIME_ZONE);
    if (today.day !== 1 || today.hour < DIGEST_HOUR) return;
    const period = previousPeriod(today);
    const due = await this.database.client
      .select({ id: users.id, email: users.email, firstName: users.firstName, lastSentPeriod: portfolioDigestPreferences.lastSentPeriod })
      .from(portfolioDigestPreferences)
      .innerJoin(users, eq(users.id, portfolioDigestPreferences.userId))
      .where(and(eq(portfolioDigestPreferences.enabled, true), eq(users.isActive, true)));
    for (const user of due.filter((u) => u.lastSentPeriod !== periodKey(today))) {
      try {
        // Marked first: a crash after sending must not send the same month twice on the next tick.
        await this.database.client.update(portfolioDigestPreferences).set({ lastSentPeriod: periodKey(today) }).where(eq(portfolioDigestPreferences.userId, user.id));
        await this.sendDigestTo(user, period.label);
      } catch (error) {
        this.logger.warn(`portfolio summary not sent (user=${user.id}): ${(error as Error).message}`);
      }
    }
  }
}
