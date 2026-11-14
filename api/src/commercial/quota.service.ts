import { HttpStatus, Injectable } from '@nestjs/common';
import { and, eq, or, sql } from 'drizzle-orm';
import { AppException } from '../common/app-exception';
import { DatabaseService } from '../db/database.service';
import { quotaUsage } from '../db/schema';
import { QUOTAS, type QuotaKey, type QuotaLimits, type QuotaPeriod } from './catalog';
import { EntitlementsService } from './entitlements.service';
import { checkQuota, limitsToWindows, quotaMessage, windowEnd, windowStart } from './quota';

const PERIODS: readonly QuotaPeriod[] = ['DAY', 'MONTH'];

/** Automated tests only: `QUOTA_TEST_AI_DAILY=3` lowers the AI daily window so a refusal can be provoked without 200 calls. Ignored in production. */
function withTestOverride(quota: QuotaKey, limits: QuotaLimits): QuotaLimits {
  const raw = process.env.QUOTA_TEST_AI_DAILY;
  if (quota !== 'ai.requests' || !raw || process.env.NODE_ENV === 'production') return limits;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? { ...limits, DAY: n } : limits;
}

/**
 * Metered, limited features (today: the AI assistant). `reserve` takes the units BEFORE the work starts, atomically: the DAY and MONTH counters of the
 * organisation are locked (SELECT … FOR UPDATE, always in the same order), checked against the limits the entitlement resolver gives (plan, trial, grants),
 * then incremented in the same transaction, so two simultaneous requests can never both take the last unit. A refusal changes nothing.
 */
@Injectable()
export class QuotaService {
  constructor(
    private readonly database: DatabaseService,
    private readonly entitlements: EntitlementsService,
  ) {}

  async reserve(organizationId: string, quota: QuotaKey, feature: string, units = 1, now: Date = new Date()): Promise<void> {
    const resolved = await this.entitlements.resolve(organizationId, now);
    // An AI request is an action: while the data is only consultable, none is served.
    if (resolved.readOnly) throw EntitlementsService.readOnly(resolved, 'l’assistant IA');
    const resolvedLimits = resolved.quotas[quota];
    if (!resolvedLimits) return;
    const limits = withTestOverride(quota, resolvedLimits);
    // Nothing limited, nothing to count (no row is written for an unlimited organisation).
    if (limits.DAY === null && limits.MONTH === null) return;
    const starts = { DAY: windowStart('DAY', now), MONTH: windowStart('MONTH', now) };

    await this.database.client.transaction(async (tx) => {
      for (const period of PERIODS) {
        await tx.insert(quotaUsage).values({ organizationId, quota, period, windowStart: starts[period] }).onConflictDoNothing();
      }
      const rows = await tx
        .select({ period: quotaUsage.period, used: quotaUsage.used })
        .from(quotaUsage)
        .where(and(
          eq(quotaUsage.organizationId, organizationId),
          eq(quotaUsage.quota, quota),
          // Each period is matched to ITS OWN window: a DAY row dated the 1st of the month must never be read as this month's total.
          or(and(eq(quotaUsage.period, 'DAY'), eq(quotaUsage.windowStart, starts.DAY)), and(eq(quotaUsage.period, 'MONTH'), eq(quotaUsage.windowStart, starts.MONTH))),
        ))
        .orderBy(quotaUsage.period)
        .for('update');
      const used = { DAY: 0, MONTH: 0 };
      for (const row of rows) if (row.period === 'DAY' || row.period === 'MONTH') used[row.period] = row.used;
      const verdict = checkQuota(limitsToWindows(limits, used), units, now);
      if (!verdict.ok) {
        throw new AppException('QUOTA_EXCEEDED', quotaMessage(quota, verdict, resolved.effectivePlan), HttpStatus.TOO_MANY_REQUESTS, {
          quota, period: verdict.period, limit: verdict.limit, used: verdict.used, resetsAt: verdict.resetsAt.toISOString(), currentPlan: resolved.effectivePlan,
        });
      }
      for (const period of PERIODS) {
        await tx
          .update(quotaUsage)
          .set({
            used: sql`${quotaUsage.used} + ${units}`,
            updatedAt: now,
            ...(period === 'MONTH' ? { byFeature: sql`jsonb_set(${quotaUsage.byFeature}, ${`{${feature}}`}::text[], (coalesce(${quotaUsage.byFeature}->>${feature}, '0')::int + ${units})::text::jsonb)` } : {}),
          })
          .where(and(eq(quotaUsage.organizationId, organizationId), eq(quotaUsage.quota, quota), eq(quotaUsage.period, period), eq(quotaUsage.windowStart, starts[period])));
      }
    });
  }

  /** What the owner sees: the limits that apply, what was used in each window, the month broken down by feature, and when each window renews. */
  async usage(organizationId: string, quota: QuotaKey, now: Date = new Date()) {
    const resolvedLimits = (await this.entitlements.resolve(organizationId, now)).quotas[quota];
    const limits = resolvedLimits ? withTestOverride(quota, resolvedLimits) : resolvedLimits;
    const starts = { DAY: windowStart('DAY', now), MONTH: windowStart('MONTH', now) };
    const rows = await this.database.client
      .select({ period: quotaUsage.period, windowStart: quotaUsage.windowStart, used: quotaUsage.used, byFeature: quotaUsage.byFeature })
      .from(quotaUsage)
      .where(and(eq(quotaUsage.organizationId, organizationId), eq(quotaUsage.quota, quota)));
    const find = (period: QuotaPeriod) => rows.find((r) => r.period === period && String(r.windowStart) === starts[period]);
    const day = find('DAY');
    const month = find('MONTH');
    return {
      quota,
      label: QUOTAS[quota].label,
      unit: QUOTAS[quota].unit,
      windows: PERIODS.map((period) => ({
        period,
        limit: limits?.[period] ?? null,
        used: (period === 'DAY' ? day : month)?.used ?? 0,
        resetsAt: windowEnd(period, now).toISOString(),
      })),
      byFeature: (month?.byFeature as Record<string, number> | undefined) ?? {},
    };
  }
}
