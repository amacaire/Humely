import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gte, lt, ne, sql } from 'drizzle-orm';
import { safeTimeZone } from '../common/zoned-time';
import { DatabaseService } from '../db/database.service';
import { organizations, reportSnapshots } from '../db/schema';
import { isPeriodOver, isValidMonth, isValidQuarter, monthRange, periodOf, quarterRange, reportName, type ReportPeriodType } from './report-period';
import { sanitizeReportSettings, type ReportSettings } from './report-settings';
import { ReportOverview, ReportsService } from './reports.service';

export type CreateReportSnapshotInput = { periodType: ReportPeriodType; year: number; month?: number; quarter?: number };

const isUniqueViolation = (cause: unknown) =>
  (cause as { code?: string; cause?: { code?: string } })?.code === '23505' || (cause as { cause?: { code?: string } })?.cause?.code === '23505';

/**
 * The report archive ("Archives des rapports"): named, frozen snapshots of ReportsService's org-wide overview for a
 * calendar month or quarter — created on demand or by ReportSchedulerService's cron. A snapshot is read back exactly as
 * generated (report-pdf.service.ts renders `overview` unchanged), never re-computed, so it can never silently drift.
 */
@Injectable()
export class ReportSnapshotsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly reports: ReportsService,
  ) {}

  private get db() {
    return this.database.client;
  }

  /** Metadata only (no `overview` payload — that can be a few hundred KB and the list never needs it). */
  async list(organizationId: string) {
    return this.db
      // The zone the archive was cut in (UTC for those made before T7), so the page shows its first and last day as generated.
      .select({ id: reportSnapshots.id, name: reportSnapshots.name, periodType: reportSnapshots.periodType, periodFrom: reportSnapshots.periodFrom, periodTo: reportSnapshots.periodTo, emailedAt: reportSnapshots.emailedAt, createdAt: reportSnapshots.createdAt, timeZone: sql<string>`coalesce(${reportSnapshots.overview} ->> 'timeZone', 'UTC')` })
      .from(reportSnapshots)
      .where(eq(reportSnapshots.organizationId, organizationId))
      .orderBy(desc(reportSnapshots.periodFrom));
  }

  async get(organizationId: string, id: string): Promise<typeof reportSnapshots.$inferSelect> {
    const [row] = await this.db.select().from(reportSnapshots).where(and(eq(reportSnapshots.id, id), eq(reportSnapshots.organizationId, organizationId)));
    if (!row) throw new NotFoundException('Rapport introuvable.');
    return row;
  }

  async remove(organizationId: string, id: string) {
    const [row] = await this.db.delete(reportSnapshots).where(and(eq(reportSnapshots.id, id), eq(reportSnapshots.organizationId, organizationId))).returning({ id: reportSnapshots.id });
    if (!row) throw new NotFoundException('Rapport introuvable.');
    return { id };
  }

  /** `generatedBy` is null for the automatic cron; a real user id for a manually-created one — surfaced nowhere yet, kept
   * for a future "created by" column without a migration. */
  /**
   * An archived report is a frozen record of a FINISHED month or quarter: a period still under way is refused, since freezing
   * it would keep partial figures forever under the period's name (and, one archive per period, block the automatic one).
   * A report of the same period that was generated before the period ended (possible before this rule) is partial: creating
   * the period again replaces it instead of answering "already exists".
   */
  async create(organizationId: string, generatedBy: string | null, input: CreateReportSnapshotInput, now = new Date()) {
    // A month is the organisation's calendar month (report-period.ts): October in Paris, not October in UTC.
    const timeZone = await this.timeZoneOf(organizationId);
    const range = this.resolveRange(input, timeZone);
    if (!isPeriodOver(range, now)) {
      throw new BadRequestException(range.from.getTime() > now.getTime()
        ? 'Impossible de créer un rapport pour une période qui n’a pas encore commencé.'
        : 'Cette période n’est pas terminée : son rapport pourra être créé à partir du premier jour de la période suivante, avec des chiffres complets.');
    }

    const name = reportName(input.periodType, range.from, timeZone);
    // Archives made before periods followed the organisation's time zone start at 00:00 UTC: the same month under the same
    // name is the same archive (never a second "Rapport mensuel - septembre 2026" next to it). Frozen ones stay as generated.
    const [legacy] = await this.db
      .select({ id: reportSnapshots.id, createdAt: reportSnapshots.createdAt, periodTo: reportSnapshots.periodTo })
      .from(reportSnapshots)
      .where(and(eq(reportSnapshots.organizationId, organizationId), eq(reportSnapshots.periodType, input.periodType), eq(reportSnapshots.name, name), ne(reportSnapshots.periodFrom, range.from)));
    if (legacy && legacy.createdAt >= legacy.periodTo) throw new ConflictException('Un rapport existe déjà pour cette période.');

    const overview = await this.reports.getOverviewForRange(organizationId, input.periodType, range.from, range.to);
    if (legacy) {
      const [replaced] = await this.db
        .update(reportSnapshots)
        .set({ periodFrom: range.from, periodTo: range.to, overview, generatedBy, createdAt: new Date(), emailedAt: null })
        .where(eq(reportSnapshots.id, legacy.id))
        .returning();
      return replaced;
    }

    try {
      const [row] = await this.db
        .insert(reportSnapshots)
        .values({ organizationId, name, periodType: input.periodType, periodFrom: range.from, periodTo: range.to, overview, generatedBy })
        .returning();
      return row;
    } catch (cause) {
      if (!isUniqueViolation(cause)) throw cause;
      const replaced = await this.replaceIfPartial(organizationId, input.periodType, range, overview, generatedBy);
      if (replaced) return replaced;
      throw new ConflictException('Un rapport existe déjà pour cette période.');
    }
  }

  /** Replaces the period's archive with fresh, complete figures when the stored one was generated before the period ended. */
  private async replaceIfPartial(organizationId: string, periodType: ReportPeriodType, range: { from: Date; to: Date }, overview: ReportOverview, generatedBy: string | null) {
    const [row] = await this.db
      .update(reportSnapshots)
      .set({ overview, generatedBy, createdAt: new Date(), emailedAt: null })
      .where(and(
        eq(reportSnapshots.organizationId, organizationId),
        eq(reportSnapshots.periodType, periodType),
        eq(reportSnapshots.periodFrom, range.from),
        lt(reportSnapshots.createdAt, range.to),
      ))
      .returning();
    return row ?? null;
  }

  /** Used only by the scheduler: creates the snapshot for `range` unless one already exists (idempotent — a restart or an
   * overlapping run of the cron must never send the same e-mail twice). Returns null, not an error, when a complete one
   * already exists; a partial one (generated before the period ended) is replaced by create() and returned, so it is e-mailed. */
  async createIfMissing(organizationId: string, periodType: ReportPeriodType, range: { from: Date; to: Date }, timeZone: string) {
    // The scheduler asks every hour of the 1st: a complete archive (generated once the period was over) is found without
    // recomputing the whole report each time.
    const [complete] = await this.db
      .select({ id: reportSnapshots.id })
      .from(reportSnapshots)
      .where(and(eq(reportSnapshots.organizationId, organizationId), eq(reportSnapshots.periodType, periodType), eq(reportSnapshots.periodFrom, range.from), gte(reportSnapshots.createdAt, range.to)));
    if (complete) return null;
    try {
      return await this.create(organizationId, null, this.toCreateInput(periodType, range.from, timeZone));
    } catch (cause) {
      if (cause instanceof ConflictException) return null;
      throw cause;
    }
  }

  async markEmailed(id: string) {
    await this.db.update(reportSnapshots).set({ emailedAt: new Date() }).where(eq(reportSnapshots.id, id));
  }

  /** The stored, frozen overview — exactly what "Voir" and "Télécharger" both read. */
  async getOverview(organizationId: string, id: string): Promise<ReportOverview> {
    return (await this.get(organizationId, id)).overview as ReportOverview;
  }

  // --- automatic e-mailing settings (Rapports → Archives des rapports → Envoi automatique) --------------------------------

  async getSettings(organizationId: string): Promise<ReportSettings> {
    const [org] = await this.db.select({ s: organizations.reportSettings }).from(organizations).where(eq(organizations.id, organizationId));
    return sanitizeReportSettings(org?.s);
  }

  async updateSettings(organizationId: string, raw: unknown): Promise<ReportSettings> {
    const settings = sanitizeReportSettings({ ...(await this.getSettings(organizationId)), ...(raw as object) });
    await this.db.update(organizations).set({ reportSettings: settings }).where(eq(organizations.id, organizationId));
    return settings;
  }

  /** Active organizations that opted into automatic e-mailing at this exact frequency — what ReportSchedulerService's cron
   * iterates. A plain in-process filter over every active org rather than a jsonb SQL predicate: this only ever runs once a
   * month or quarter, so the extra clarity is worth far more than the (negligible) saved round-trip. */
  async listEnabledOrganizations(frequency: ReportSettings['frequency']): Promise<Array<{ id: string; timeZone: string }>> {
    const rows = await this.db.select({ id: organizations.id, s: organizations.reportSettings, timezone: organizations.timezone }).from(organizations).where(eq(organizations.isActive, true));
    return rows
      .filter((r) => { const s = sanitizeReportSettings(r.s); return s.enabled && s.frequency === frequency && s.recipients.length > 0; })
      .map((r) => ({ id: r.id, timeZone: safeTimeZone(r.timezone) }));
  }

  async timeZoneOf(organizationId: string): Promise<string> {
    const [row] = await this.db.select({ timezone: organizations.timezone }).from(organizations).where(eq(organizations.id, organizationId));
    return safeTimeZone(row?.timezone);
  }

  private resolveRange(input: CreateReportSnapshotInput, timeZone: string): { from: Date; to: Date } {
    if (input.periodType === 'MONTH') {
      if (input.month === undefined || !isValidMonth(input.month)) throw new BadRequestException('month doit être compris entre 1 et 12.');
      return monthRange(input.year, input.month, timeZone);
    }
    if (input.quarter === undefined || !isValidQuarter(input.quarter)) throw new BadRequestException('quarter doit être compris entre 1 et 4.');
    return quarterRange(input.year, input.quarter, timeZone);
  }

  private toCreateInput(periodType: ReportPeriodType, from: Date, timeZone: string): CreateReportSnapshotInput {
    const { year, month, quarter } = periodOf(periodType, from, timeZone);
    return periodType === 'MONTH' ? { periodType, year, month } : { periodType, year, quarter };
  }
}
