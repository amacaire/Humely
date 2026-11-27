// Pure (Jest-testable): the consolidated report of a portfolio — one row per client, the CSV, the figures at its head and the monthly summary e-mail.
//
// Every number comes from the client's own latest organisation-level risk snapshot (risk_aggregate_snapshots), already computed with the
// platform's measurement rules: this module never recomputes a rate, it only lines clients up. A client whose snapshot is suppressed (too few
// people to show a figure without pointing at someone) or absent has NO figure — empty cells, never a zero that would read as "perfect".

import { csvCell } from '../common/csv';
import { HUMELY_LOGO, STANDARD_FOOTER, assertSafeUrl, bulletsHtml, button, emailDocument, esc, eyebrow, fallbackLink, heading, metrics, paragraph, title as titleBlock } from '../common/email-kit/email-kit';
import { RISK_LEVEL_LABELS } from '../risk/engine/explain';
import { COMMERCIAL_LABELS, normalizeCommercialStatus, type OrgStatus, type SubscriptionState } from './portfolio-rules';

export type RiskTrend = 'IMPROVING' | 'STABLE' | 'DETERIORATING' | 'INSUFFICIENT_DATA';

/**
 * What a client's figures are, in one word. MEASURED: a risk score exists. INSUFFICIENT: the risk model ran but could not score anyone yet (no or too little
 * activity) — NOT "zero risk". MASKED: too few people to show a figure without pointing at someone. NONE: the model never ran for this client. A figure of
 * a state other than MEASURED is never read as good news.
 */
export type DataState = 'MEASURED' | 'INSUFFICIENT' | 'MASKED' | 'NONE';

/** The exact numerators and denominators of the 90-day rates, summed over the client's active employees (the very rows its aggregate is computed from). */
export type ReportCounts = { exposures: number; clicks: number; reported: number; trainingAssigned: number; trainingCompleted: number };

export type ReportRow = {
  organizationId: string;
  name: string;
  status: OrgStatus;
  commercialStatus: string | null;
  subscription: SubscriptionState | null;
  employees: number | null;
  /** 0–100, null when there is no figure (no data, or too few people). */
  score: number | null;
  level: string | null;
  trend: RiskTrend | null;
  /** Points of risk gained (+) or lost (−) over the period. A lower score is better. */
  change30d: number | null;
  change90d: number | null;
  /** Whole percents over 90 days. */
  clickRate: number | null;
  reportRate: number | null;
  trainingRate: number | null;
  coverage: number | null;
  calculatedOn: string | null;
  dataState: DataState;
  /** Exact counts behind the rates (null: not available — masked, never calculated, or calculated before counts were read). */
  counts: ReportCounts | null;
  /** People in the client's calculation, and how many of them were actually scored. */
  population: number | null;
  measured: number | null;
};

export const DATA_STATE_LABELS: Record<DataState, string> = { MEASURED: 'Mesuré', INSUFFICIENT: 'Données insuffisantes', MASKED: 'Masqué (trop peu de personnes)', NONE: 'Jamais calculé' };
export const STATUS_LABELS: Record<OrgStatus, string> = { ACTIVE: 'Actif', SUSPENDED: 'Suspendu', ARCHIVED: 'Archivé' };
export const SUBSCRIPTION_LABELS: Record<SubscriptionState, string> = { SUBSCRIBED: 'Abonné', TRIAL: 'Essai', TRIAL_ENDING: 'Essai bientôt terminé', TRIAL_ENDED: 'Essai terminé', PAYMENT_LATE: 'Paiement en retard', NONE: '—' };
export const TREND_LABELS: Record<RiskTrend, string> = { IMPROVING: 'En amélioration', STABLE: 'Stable', DETERIORATING: 'En dégradation', INSUFFICIENT_DATA: 'Données insuffisantes' };

const toPercent = (fraction: unknown): number | null => (typeof fraction === 'number' && Number.isFinite(fraction) ? Math.round(fraction * 100) : null);

/** The figures of one client from its snapshot row (null when the client has none). */
export function rowFromSnapshot(
  base: Pick<ReportRow, 'organizationId' | 'name' | 'status' | 'commercialStatus' | 'subscription' | 'employees'>,
  snapshot: { score: number | null; riskLevel: string | null; trend: string | null; change30d: number | null; change90d: number | null; coveragePercent: number; suppressed: boolean; rates: unknown; calculatedOn: string; userCount?: number; measuredCount?: number } | null,
  counts: ReportCounts | null = null,
): ReportRow {
  if (!snapshot || snapshot.suppressed) {
    return { ...base, score: null, level: null, trend: null, change30d: null, change90d: null, clickRate: null, reportRate: null, trainingRate: null, coverage: null, calculatedOn: snapshot ? snapshot.calculatedOn : null, dataState: snapshot ? 'MASKED' : 'NONE', counts: null, population: null, measured: null };
  }
  const rates = (snapshot.rates ?? {}) as Record<string, unknown>;
  return {
    ...base,
    score: snapshot.score,
    level: snapshot.riskLevel,
    trend: (['IMPROVING', 'STABLE', 'DETERIORATING', 'INSUFFICIENT_DATA'] as string[]).includes(snapshot.trend ?? '') ? (snapshot.trend as RiskTrend) : null,
    change30d: snapshot.change30d,
    change90d: snapshot.change90d,
    clickRate: toPercent(rates.clickRate90),
    reportRate: toPercent(rates.reportRate90),
    trainingRate: toPercent(rates.trainingCompletionRate),
    coverage: snapshot.coveragePercent,
    calculatedOn: snapshot.calculatedOn,
    dataState: snapshot.score === null ? 'INSUFFICIENT' : 'MEASURED',
    counts,
    population: snapshot.userCount ?? null,
    measured: snapshot.measuredCount ?? null,
  };
}

const levelLabel = (level: string | null) => (level && level in RISK_LEVEL_LABELS ? RISK_LEVEL_LABELS[level as keyof typeof RISK_LEVEL_LABELS] : '');

export const CSV_HEADER = ['Client', 'Statut', 'Statut commercial', 'Abonnement', 'Collaborateurs', 'Score de risque (0-100)', 'Niveau de risque', 'Tendance', 'Évolution 30 j (points)', 'Évolution 90 j (points)', 'Taux de clic 90 j (%)', 'Taux de signalement 90 j (%)', 'Formations terminées (%)', 'Couverture (%)', 'Mesuré le', 'État des données'];

/**
 * The CSV a spreadsheet opens: semicolon-separated with a byte-order mark (French Excel), every text cell neutralised against formula injection
 * (a client named "=HYPERLINK(…)" is text, not a formula). A lower risk score is better; the evolution columns are in points of risk (negative = improved).
 */
export function reportCsv(rows: ReportRow[]): string {
  const d = ';';
  const lines = [CSV_HEADER.map((h) => csvCell(h, d)).join(d)];
  for (const r of rows) {
    const commercial = normalizeCommercialStatus(r.commercialStatus);
    lines.push([
      csvCell(r.name, d), csvCell(STATUS_LABELS[r.status], d), csvCell(commercial ? COMMERCIAL_LABELS[commercial] : '', d), csvCell(r.subscription ? SUBSCRIPTION_LABELS[r.subscription] : '', d),
      csvCell(r.employees, d), csvCell(r.score, d), csvCell(levelLabel(r.level), d), csvCell(r.trend ? TREND_LABELS[r.trend] : '', d),
      csvCell(r.change30d, d), csvCell(r.change90d, d), csvCell(r.clickRate, d), csvCell(r.reportRate, d), csvCell(r.trainingRate, d), csvCell(r.coverage, d), csvCell(r.calculatedOn, d), csvCell(DATA_STATE_LABELS[r.dataState], d),
    ].join(d));
  }
  return `﻿${lines.join('\r\n')}\r\n`;
}

// ── The figures at the head of a report ───────────────────────────────────────────────────────────────────────────────────────────────

/** Exact portfolio rates: Σ numerators / Σ denominators over the clients that have counts — never the average of the clients' percentages. */
export type RateTotals = { clients: number; exposures: number; clicks: number; reported: number; trainingAssigned: number; trainingCompleted: number; clickRate: number | null; reportRate: number | null; trainingRate: number | null };

export type ReportSummary = {
  clients: number;
  /** By data state: a client that is not MEASURED is counted here, never folded into an average. */
  measured: number;
  insufficient: number;
  masked: number;
  none: number;
  /** The mean of the measured clients' scores — each client counts once, whatever its size (a score is not additive: it has no "sum over employees"). */
  averageScore: number | null;
  medianScore: number | null;
  totals: RateTotals;
  improving: number;
  deteriorating: number;
  stable: number;
  byLevel: Record<string, number>;
  /** The highest risk scores first (at most 5): where the reseller should look. */
  highestRisk: Array<{ organizationId: string; name: string; score: number; level: string | null }>;
};

const mean = (values: number[]): number | null => (values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null);
const median = (values: number[]): number | null => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length / 2;
  return Math.round(sorted.length % 2 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2);
};
const percent = (num: number, den: number): number | null => (den > 0 ? Math.round((num / den) * 100) : null);

/**
 * The rates of the whole set: every count is summed and divided ONCE. A client of 400 people weighs 400 times a client of 1, as it should; a client without
 * counts (masked, never calculated, calculated before counts were read) is simply not in them — and `clients` says how many are.
 */
export function rateTotals(rows: ReportRow[]): RateTotals {
  const withCounts = rows.filter((r): r is ReportRow & { counts: ReportCounts } => r.counts !== null && r.dataState !== 'MASKED');
  const sum = (k: keyof ReportCounts) => withCounts.reduce((t, r) => t + r.counts[k], 0);
  const exposures = sum('exposures'); const clicks = sum('clicks'); const reported = sum('reported'); const trainingAssigned = sum('trainingAssigned'); const trainingCompleted = sum('trainingCompleted');
  return { clients: withCounts.length, exposures, clicks, reported, trainingAssigned, trainingCompleted, clickRate: percent(clicks, exposures), reportRate: percent(reported, exposures), trainingRate: percent(trainingCompleted, trainingAssigned) };
}

export function reportSummary(rows: ReportRow[]): ReportSummary {
  const measured = rows.filter((r) => r.score !== null);
  const byLevel: Record<string, number> = {};
  for (const r of measured) if (r.level) byLevel[r.level] = (byLevel[r.level] ?? 0) + 1;
  const scores = measured.map((r) => r.score as number);
  return {
    clients: rows.length,
    measured: measured.length,
    insufficient: rows.filter((r) => r.dataState === 'INSUFFICIENT').length,
    masked: rows.filter((r) => r.dataState === 'MASKED').length,
    none: rows.filter((r) => r.dataState === 'NONE').length,
    averageScore: mean(scores),
    medianScore: median(scores),
    totals: rateTotals(rows),
    improving: rows.filter((r) => r.trend === 'IMPROVING').length,
    deteriorating: rows.filter((r) => r.trend === 'DETERIORATING').length,
    stable: rows.filter((r) => r.trend === 'STABLE').length,
    byLevel,
    highestRisk: measured.slice().sort((a, b) => b.score! - a.score! || a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })).slice(0, 5).map((r) => ({ organizationId: r.organizationId, name: r.name, score: r.score!, level: r.level })),
  };
}

// ── The month a summary e-mail speaks of ──────────────────────────────────────────────────────────────────────────────────────────────

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** "2026-11" for the month containing `parts` — the key that makes a month's e-mail go out once. */
export const periodKey = (parts: { year: number; month: number }): string => `${parts.year}-${String(parts.month).padStart(2, '0')}`;

/** The month before, as a key and in words ("octobre 2026"): the summary sent on the 1st of November speaks of October. */
export function previousPeriod(parts: { year: number; month: number }): { key: string; label: string } {
  const year = parts.month === 1 ? parts.year - 1 : parts.year;
  const month = parts.month === 1 ? 12 : parts.month - 1;
  return { key: periodKey({ year, month }), label: `${MONTHS[month - 1]} ${year}` };
}

// ── The monthly summary e-mail ────────────────────────────────────────────────────────────────────────────────────────────────────────

export type DigestData = {
  firstName: string;
  periodLabel: string;
  summary: ReportSummary;
  /** Clients that need attention (the portfolio's "À traiter" queue): name and reasons. */
  attention: Array<{ name: string; reasons: string[] }>;
  excluded: number;
  url: string;
};

const pct = (v: number | null) => (v === null ? '—' : `${v} %`);

export function renderPortfolioDigest(data: DigestData): { subject: string; html: string; text: string } {
  const url = assertSafeUrl(data.url);
  const s = data.summary;
  const subject = `Votre portefeuille Humely — ${data.periodLabel}`;
  const hello = data.firstName.trim() ? `Bonjour ${data.firstName.trim()},` : 'Bonjour,';
  const attention = data.attention.slice(0, 8);
  const attentionItems = attention.map((a) => `<strong style="color:#1E1B4B;">${esc(a.name)}</strong> — ${esc(a.reasons.join(', '))}`);
  const highest = s.highestRisk.map((h) => `<strong style="color:#1E1B4B;">${esc(h.name)}</strong> — ${h.score}/100${h.level ? ` (${esc(levelLabel(h.level).toLowerCase())})` : ''}`);
  const html = emailDocument({
    title: subject,
    preheader: `${s.clients} client${s.clients > 1 ? 's' : ''}${s.averageScore === null ? '' : `, score moyen ${s.averageScore}/100`} — ${data.periodLabel}.`,
    logo: HUMELY_LOGO,
    blocks: [
      eyebrow('Résumé mensuel'),
      titleBlock(`Votre portefeuille — ${data.periodLabel}`),
      paragraph(`${hello} voici où en sont vos ${s.clients} client${s.clients > 1 ? 's' : ''}${s.measured < s.clients ? ` (${s.measured} mesuré${s.measured > 1 ? 's' : ''})` : ''}.`, { top: 20 }),
      metrics([
        { label: 'Score moyen', value: s.averageScore === null ? '—' : `${s.averageScore}/100` },
        { label: 'Taux de clic', value: pct(s.totals.clickRate) },
        { label: 'Signalement', value: pct(s.totals.reportRate) },
        { label: 'Formations', value: pct(s.totals.trainingRate) },
      ]),
      paragraph(`${s.improving} client${s.improving > 1 ? 's' : ''} en amélioration, ${s.deteriorating} en dégradation.`, { size: 'small', top: 16 }),
      ...(attentionItems.length ? [heading('À traiter'), bulletsHtml(attentionItems, 10)] : []),
      ...(highest.length ? [heading('Risque le plus élevé'), bulletsHtml(highest, 10)] : []),
      ...(data.excluded > 0 ? [paragraph(`${data.excluded} client${data.excluded > 1 ? 's' : ''} non repris : vos droits n’y permettent pas de voir les rapports.`, { size: 'small', top: 8 })] : []),
      button('Ouvrir le portefeuille', url),
      fallbackLink(url),
    ],
    footer: ['Vous recevez ce résumé car vous l’avez activé dans Mes organisations → Rapport. Vous pouvez le désactiver au même endroit.', STANDARD_FOOTER[1]],
  });

  const text = [
    `Votre portefeuille — ${data.periodLabel}`,
    '',
    `${hello} voici où en sont vos ${s.clients} client${s.clients > 1 ? 's' : ''}.`,
    '',
    `Score moyen (un client = une voix) : ${s.averageScore === null ? '—' : `${s.averageScore}/100`}`,
    `Taux de clic : ${pct(s.totals.clickRate)} · Signalement : ${pct(s.totals.reportRate)} · Formations : ${pct(s.totals.trainingRate)} (calculés sur l’ensemble des personnes, pas en moyenne des clients)`,
    `${s.improving} en amélioration, ${s.deteriorating} en dégradation.`,
    ...(attention.length ? ['', 'À traiter :', ...attention.map((a) => `- ${a.name} — ${a.reasons.join(', ')}`)] : []),
    ...(s.highestRisk.length ? ['', 'Risque le plus élevé :', ...s.highestRisk.map((h) => `- ${h.name} — ${h.score}/100`)] : []),
    ...(data.excluded > 0 ? ['', `${data.excluded} client(s) non repris : vos droits n’y permettent pas de voir les rapports.`] : []),
    '',
    `Ouvrir le portefeuille : ${url}`,
  ].join('\n');

  return { subject, html, text };
}
