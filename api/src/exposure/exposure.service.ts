import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { and, asc, count, desc, eq, gt, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import { CacheService } from '../common/cache.service';
import { DatabaseService } from '../db/database.service';
import { employeeExposureChecks, employees, organizations } from '../db/schema';
import { BREACH_PROVIDER, type BreachProvider } from './breach-provider';
import { PrivacySettingsService } from '../privacy/privacy-settings.service';
import {
  EXPOSURE_LEVELS, EXPOSURE_V1, isCheckableEmail, isDue, nextCheckAfter, sanitizeExposureSettings,
  type CheckState, type ExposureLevel, type ExposureSettings, type PasswordExposure,
} from './hackmyip';

const hashEmail = (email: string) => createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const LEVEL_RANK = sql`case ${employeeExposureChecks.level} when 'CRITICAL' then 4 when 'HIGH' then 3 when 'MEDIUM' then 2 when 'LOW' then 1 else 0 end`;
const HAS_PLAIN_TEXT = sql`coalesce((${employeeExposureChecks.passwords} ->> 'plainText')::int, 0) > 0`;

export interface ChunkResult {
  processed: number;
  remaining: number;
  /** Why the chunk ended early: the provider is down, or it asked us to slow down. */
  stopped: null | 'PROVIDER_DOWN' | 'RATE_LIMITED' | 'DISABLED';
  retryAfterSeconds: number | null;
}

/**
 * Data-breach monitoring of the organisation's employees' e-mail addresses. Off by default; enabling records who accepted that the
 * addresses are sent to a third party. Nothing here feeds the Human Risk score. Every query is scoped by organisation.
 */
@Injectable()
export class ExposureService {
  private readonly logger = new Logger(ExposureService.name);

  constructor(
    private readonly database: DatabaseService,
    @Inject(BREACH_PROVIDER) private readonly provider: BreachProvider,
    private readonly cache: CacheService,
    private readonly privacy: PrivacySettingsService,
  ) {}

  /** The Action Center is cached for a few minutes: what this module changes must show at once (or disappear at once). */
  private invalidateRisk(organizationId: string) {
    return this.cache.delByPrefix(`risk:organization:${organizationId}:`);
  }

  // ---- settings (consent) ---------------------------------------------------------------------------------------------

  async getSettings(organizationId: string): Promise<ExposureSettings> {
    const [org] = await this.database.client.select({ settings: organizations.exposureSettings }).from(organizations).where(eq(organizations.id, organizationId));
    return sanitizeExposureSettings(org?.settings);
  }

  /** Enabling is refused without the explicit acknowledgement; it records who and when. */
  async enable(organizationId: string, actorEmail: string, acknowledged: boolean): Promise<ExposureSettings> {
    if (!acknowledged) throw new BadRequestException('Vous devez confirmer que les adresses e-mail seront transmises à un prestataire tiers.');
    const settings: ExposureSettings = { enabled: true, acknowledgedAt: new Date().toISOString(), acknowledgedBy: actorEmail.slice(0, 255) };
    await this.database.client.update(organizations).set({ exposureSettings: settings }).where(eq(organizations.id, organizationId));
    await this.invalidateRisk(organizationId);
    return settings;
  }

  /** Switching off also DELETES every stored result: nothing is kept "just in case". */
  async disable(organizationId: string): Promise<{ deleted: number }> {
    await this.database.client.update(organizations).set({ exposureSettings: { enabled: false, acknowledgedAt: null, acknowledgedBy: null } }).where(eq(organizations.id, organizationId));
    const rows = await this.database.client.delete(employeeExposureChecks).where(eq(employeeExposureChecks.organizationId, organizationId)).returning({ id: employeeExposureChecks.id });
    await this.invalidateRisk(organizationId);
    return { deleted: rows.length };
  }

  async organizationsWithMonitoring(): Promise<string[]> {
    const rows = await this.database.client.select({ id: organizations.id, settings: organizations.exposureSettings }).from(organizations).where(eq(organizations.isActive, true));
    return rows.filter((r) => sanitizeExposureSettings(r.settings).enabled).map((r) => r.id);
  }

  // ---- scanning -------------------------------------------------------------------------------------------------------

  private async activeEmployees(organizationId: string) {
    return this.database.client
      .select({ id: employees.id, email: employees.email })
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE')));
  }

  private async due(organizationId: string, now: Date) {
    const people = (await this.activeEmployees(organizationId)).filter((p) => isCheckableEmail(p.email));
    const rows = await this.database.client.select().from(employeeExposureChecks).where(eq(employeeExposureChecks.organizationId, organizationId));
    const byEmployee = new Map(rows.map((r) => [r.employeeId, { status: r.status as CheckState['status'], emailHash: r.emailHash, checkedAt: r.checkedAt, nextCheckAt: r.nextCheckAt }]));
    return people.filter((p) => isDue(byEmployee.get(p.id), hashEmail(p.email), now)).map((p) => ({ ...p, hash: hashEmail(p.email) }));
  }

  /**
   * One bounded slice of work: at most `chunkSize` people, spaced under the provider's rate limit. Resumable by construction — what is done
   * is written as it goes and "due" is recomputed from the table — and it stops (never loops) when the provider is down or asks to slow down.
   */
  async runChunk(organizationId: string, options: { spacingMs?: number; chunkSize?: number; now?: Date } = {}): Promise<ChunkResult> {
    const now = options.now ?? new Date();
    if (!(await this.getSettings(organizationId)).enabled) return { processed: 0, remaining: 0, stopped: 'DISABLED', retryAfterSeconds: null };
    // EXPOSURE_SPACING_MS: only meant for tests against a local mock (the real provider is rate-limited).
    const spacing = options.spacingMs ?? (Number(process.env.EXPOSURE_SPACING_MS) || EXPOSURE_V1.spacingMs);
    const todo = await this.due(organizationId, now);
    const batch = todo.slice(0, options.chunkSize ?? EXPOSURE_V1.chunkSize);
    let processed = 0;
    let failures = 0;
    let attempted = 0;

    for (const person of batch) {
      if (attempted > 0) await sleep(spacing);
      attempted += 1;
      const result = await this.provider.check(person.email);
      const at = new Date();
      if (result.outcome === 'RATE_LIMITED') return { processed, remaining: todo.length - processed, stopped: 'RATE_LIMITED', retryAfterSeconds: result.retryAfterSeconds };

      // The person may have been disabled or erased while the job was waiting: never write a result for someone who is gone.
      if (!(await this.getSettings(organizationId)).enabled) return { processed, remaining: 0, stopped: 'DISABLED', retryAfterSeconds: null };
      const [previous] = await this.database.client.select({ attempts: employeeExposureChecks.attempts }).from(employeeExposureChecks).where(and(eq(employeeExposureChecks.organizationId, organizationId), eq(employeeExposureChecks.employeeId, person.id)));
      const checked = result.outcome === 'CHECKED';
      const values = {
        organizationId, employeeId: person.id, emailHash: person.hash,
        status: checked ? 'CHECKED' : result.outcome === 'INVALID' ? 'INVALID' : 'UNAVAILABLE',
        breachCount: checked ? result.breaches : null,
        level: checked ? result.level : null,
        score: checked ? result.score : null,
        services: checked ? result.services : [],
        passwords: checked ? (result.passwords as PasswordExposure | null) : null,
        attempts: checked ? 0 : (previous?.attempts ?? 0) + 1,
        lastError: result.outcome === 'UNAVAILABLE' ? result.reason.slice(0, 40) : null,
        checkedAt: at,
        nextCheckAt: nextCheckAfter(result, at),
      };
      try {
        await this.database.client
          .insert(employeeExposureChecks)
          .values(values)
          .onConflictDoUpdate({ target: [employeeExposureChecks.organizationId, employeeExposureChecks.employeeId], set: values });
      } catch (error) {
        // The employee row vanished between the read and the write (erasure): nothing to record.
        if ((error as { code?: string }).code === '23503') continue;
        throw error;
      }

      if (result.outcome === 'UNAVAILABLE') {
        failures += 1;
        if (failures >= EXPOSURE_V1.maxConsecutiveFailures) {
          this.logger.warn(`exposure: provider unavailable, pausing (org=${organizationId})`);
          return { processed, remaining: todo.length - processed, stopped: 'PROVIDER_DOWN', retryAfterSeconds: EXPOSURE_V1.retryAfterFailureMinutes * 60 };
        }
      } else {
        failures = 0;
        processed += 1;
      }
    }
    if (processed > 0) await this.invalidateRisk(organizationId);
    return { processed, remaining: Math.max(0, todo.length - batch.length), stopped: null, retryAfterSeconds: null };
  }

  // ---- reading --------------------------------------------------------------------------------------------------------

  /** `exactCounts`: may read an exact small count about the whole organisation (individual permission and no group scope). `individualAccess` (defaults to it)
   * only tells the screen whether to offer the named list, which the server scopes. */
  async overview(organizationId: string, exactCounts: boolean, individualAccess: boolean = exactCounts) {
    const settings = await this.getSettings(organizationId);
    const base = { enabled: settings.enabled, acknowledgedAt: settings.acknowledgedAt, acknowledgedBy: settings.enabled ? settings.acknowledgedBy : null, provider: this.provider.name, individualAccess };
    if (!settings.enabled) return { ...base, progress: null, levels: null, affected: null, affectedHidden: false, plainTextPasswords: null, lastCheckedAt: null };

    const eligible = (await this.activeEmployees(organizationId)).filter((p) => isCheckableEmail(p.email)).length;
    const rows = await this.database.client
      .select({
        status: employeeExposureChecks.status,
        level: employeeExposureChecks.level,
        n: count(),
        plain: sql<number>`count(*) filter (where ${HAS_PLAIN_TEXT})::int`,
        last: sql<Date | null>`max(${employeeExposureChecks.checkedAt})`,
      })
      .from(employeeExposureChecks)
      .innerJoin(employees, and(eq(employees.id, employeeExposureChecks.employeeId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE')))
      .where(and(eq(employeeExposureChecks.organizationId, organizationId), eq(employees.organizationId, organizationId)))
      .groupBy(employeeExposureChecks.status, employeeExposureChecks.level);
    const sum = (fn: (r: (typeof rows)[number]) => boolean, pick: (r: (typeof rows)[number]) => number = (r) => Number(r.n)) => rows.filter(fn).reduce((a, r) => a + pick(r), 0);
    const checked = sum((r) => r.status === 'CHECKED');
    const unavailable = sum((r) => r.status === 'UNAVAILABLE');
    const levels = Object.fromEntries(EXPOSURE_LEVELS.map((l) => [l, sum((r) => r.status === 'CHECKED' && r.level === l)])) as Record<ExposureLevel, number>;
    const affected = checked - levels.NONE;
    const plain = sum((r) => r.status === 'CHECKED' && r.level !== 'NONE', (r) => Number(r.plain));
    const last = rows.map((r) => r.last).filter((d): d is Date => d !== null).reduce<Date | null>((m, d) => (m === null || new Date(d) > m ? new Date(d) : m), null);

    // Same rule — and the same threshold, the organisation's (Paramètres → Human Risk) — as elsewhere in Human Risk: without the
    // individual permission, a tiny count would point at a person.
    const minGroupSize = await this.privacy.minGroupSize(organizationId);
    const hidden = !exactCounts && affected > 0 && affected < minGroupSize;
    return {
      ...base,
      minGroupSize,
      progress: { eligible, checked, unavailable, pending: Math.max(0, eligible - checked - unavailable) },
      levels: hidden ? null : levels,
      affected: hidden ? null : affected,
      affectedHidden: hidden,
      plainTextPasswords: hidden ? null : plain,
      lastCheckedAt: last,
    };
  }

  /** The collaborators found in a breach. Names and figures only — no address, and nothing framed as a fault (it is not one). */
  /** `scopedIds`: the group scope of the reader (null = the whole organisation; an empty list = nobody). */
  async list(organizationId: string, filters: { level?: string; search?: string; page?: number; limit?: number; scopedIds?: string[] | null }) {
    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(100, Math.max(1, filters.limit ?? 25));
    const conditions = [
      eq(employeeExposureChecks.organizationId, organizationId), eq(employeeExposureChecks.status, 'CHECKED'), gt(employeeExposureChecks.breachCount, 0),
      eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE'),
    ];
    if (filters.scopedIds) conditions.push(filters.scopedIds.length ? inArray(employees.id, filters.scopedIds) : sql`false`);
    if (filters.level && (EXPOSURE_LEVELS as string[]).includes(filters.level) && filters.level !== 'NONE') conditions.push(eq(employeeExposureChecks.level, filters.level));
    const term = filters.search?.trim();
    if (term) {
      const like = `%${term.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
      conditions.push(or(ilike(employees.firstName, like), ilike(employees.lastName, like))!);
    }
    const where = and(...conditions);
    const [rows, totals] = await Promise.all([
      this.database.client
        .select({ employeeId: employees.id, firstName: employees.firstName, lastName: employees.lastName, check: employeeExposureChecks })
        .from(employeeExposureChecks)
        .innerJoin(employees, eq(employees.id, employeeExposureChecks.employeeId))
        .where(where)
        .orderBy(desc(LEVEL_RANK), desc(HAS_PLAIN_TEXT), desc(employeeExposureChecks.breachCount), asc(employees.id))
        .limit(limit)
        .offset((page - 1) * limit),
      this.database.client.select({ n: count() }).from(employeeExposureChecks).innerJoin(employees, eq(employees.id, employeeExposureChecks.employeeId)).where(where),
    ]);
    return {
      items: rows.map((r) => ({
        employeeId: r.employeeId,
        name: `${r.firstName} ${r.lastName}`.trim(),
        breaches: r.check.breachCount ?? 0,
        level: r.check.level as ExposureLevel,
        plainTextPasswords: (r.check.passwords as PasswordExposure | null)?.plainText ?? 0,
        services: (r.check.services as string[]).slice(0, 5),
        checkedAt: r.check.checkedAt,
      })),
      total: Number(totals[0]?.n ?? 0),
      page,
      limit,
    };
  }

  /** For the Action Center: aggregate only. */
  async summaryForActions(organizationId: string): Promise<{ enabled: boolean; checked: number; affected: number; plainText: number }> {
    if (!(await this.getSettings(organizationId)).enabled) return { enabled: false, checked: 0, affected: 0, plainText: 0 };
    const [row] = await this.database.client
      .select({
        checked: count(),
        affected: sql<number>`count(*) filter (where ${employeeExposureChecks.breachCount} > 0)::int`,
        plain: sql<number>`count(*) filter (where ${employeeExposureChecks.breachCount} > 0 and ${HAS_PLAIN_TEXT})::int`,
      })
      .from(employeeExposureChecks)
      .innerJoin(employees, and(eq(employees.id, employeeExposureChecks.employeeId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE')))
      .where(and(eq(employeeExposureChecks.organizationId, organizationId), eq(employeeExposureChecks.status, 'CHECKED')));
    return { enabled: true, checked: Number(row?.checked ?? 0), affected: Number(row?.affected ?? 0), plainText: Number(row?.plain ?? 0) };
  }
}
