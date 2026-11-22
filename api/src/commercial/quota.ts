// Pure quota arithmetic: which window a use falls in, and whether a use fits. The atomic "reserve" lives in the database (UPDATE … WHERE used + n <= limit),
// so two simultaneous requests can never both pass the last unit; this module only decides windows and wording.
import type { PlanId, QuotaKey, QuotaLimits, QuotaPeriod } from './catalog';
import { AI_MONTHLY_REQUESTS, QUOTAS } from './catalog';

/** Calendar windows in UTC, so every server and every test agrees on where a day or a month starts. Returned as `YYYY-MM-DD`. */
export function windowStart(period: QuotaPeriod, now: Date): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return period === 'DAY' ? `${y}-${m}-${d}` : `${y}-${m}-01`;
}

/** Start of the NEXT window: when a refused organisation can use the feature again. */
export function windowEnd(period: QuotaPeriod, now: Date): Date {
  return period === 'DAY'
    ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1))
    : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

export type QuotaWindow = { period: QuotaPeriod; limit: number | null; used: number };
export type QuotaVerdict = { ok: true } | { ok: false; period: QuotaPeriod; limit: number; used: number; resetsAt: Date };

/** The first window that cannot take `requested` more units (the day is checked before the month: it is the tighter, sooner-resetting one). */
export function checkQuota(windows: QuotaWindow[], requested: number, now: Date): QuotaVerdict {
  for (const w of [...windows].sort((a, b) => (a.period === 'DAY' ? 0 : 1) - (b.period === 'DAY' ? 0 : 1))) {
    if (w.limit !== null && w.used + requested > w.limit) return { ok: false, period: w.period, limit: w.limit, used: w.used, resetsAt: windowEnd(w.period, now) };
  }
  return { ok: true };
}

export function limitsToWindows(limits: QuotaLimits, used: Record<QuotaPeriod, number>): QuotaWindow[] {
  return (['DAY', 'MONTH'] as const).map((period) => ({ period, limit: limits[period], used: used[period] ?? 0 }));
}

/** What to do next when the MONTHLY quota is used up (never for the daily technical safeguard, which no plan can raise): the next offer, or a conversation for the top ones. */
export function quotaUpgradeHint(plan: PlanId | null, period: QuotaPeriod): string | null {
  if (period !== 'MONTH') return null;
  if (plan === 'essentiel') return `L’offre Pro en inclut ${AI_MONTHLY_REQUESTS.pro} par mois.`;
  if (plan === 'pro') return `L’offre Entreprise en inclut ${AI_MONTHLY_REQUESTS.entreprise.toLocaleString('fr-FR')} par mois.`;
  if (plan === 'entreprise') return 'Pour un volume supérieur, contactez-nous.';
  return null;
}

export function quotaMessage(quota: QuotaKey, verdict: Extract<QuotaVerdict, { ok: false }>, plan: PlanId | null = null): string {
  const label = QUOTAS[quota].label.toLowerCase();
  const when = verdict.period === 'DAY' ? 'aujourd’hui' : 'ce mois-ci';
  const resets = verdict.resetsAt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const hint = quotaUpgradeHint(plan, verdict.period);
  return `Votre organisation a utilisé ses ${verdict.limit} ${label} ${when}. Elles se renouvellent le ${resets}.${hint ? ` ${hint}` : ''}`;
}
