// What the privacy pages say about the organisation's data, derived ONLY from the values and answers the API really gives — nothing invented, nothing simulated.
// The rules themselves are the API's (api/src/common/privacy-settings.ts, organizations/*, exposure/*): this file words them, draws their proportions and tells what came back.

import { tr } from './i18n';

export const OBSERVATION_MIN = 1;
export const OBSERVATION_MAX = 90;
export const OBSERVATION_RECOMMENDED = 7;
export const MIN_GROUP_FLOOR = 3;
export const MIN_GROUP_CEILING = 50;
export const MIN_GROUP_RECOMMENDED = 5;
/** Same list as the API: each is a policy someone can name. `null` = until the person is erased (the default). */
export const RETENTION_CHOICES: Array<number | null> = [null, 6, 12, 24, 36];

export const clampInt = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, Math.round(value)));

/** The two group sizes the threshold tells apart: the largest one that is hidden, and the smallest one that is shown. */
export function thresholdExample(min: number): { hidden: number; shown: number } {
  return { hidden: Math.max(1, min - 1), shown: min };
}

/** How a number of observation days reads: what a short window gives up, what a long one costs. */
export function observationConsequence(days: number): string {
  if (days <= 3) return tr('Fenêtre courte : les résultats arrivent vite, mais les personnes absentes pendant ces {count, plural, one {# jour} other {# jours}} ne sont pas prises en compte.', { count: days });
  if (days <= 14) return tr('Un bon équilibre : les personnes absentes quelques jours sont prises en compte, et les résultats arrivent dans la quinzaine.');
  if (days <= 30) return tr('Fenêtre longue : plus de personnes prises en compte, mais les résultats et le rapport n’arrivent qu’après {count, plural, one {# jour} other {# jours}}.', { count: days });
  return tr('Fenêtre très longue : les résultats et le rapport n’arrivent qu’après {count, plural, one {# jour} other {# jours}}. Les réactions tardives sont comptées, mais la campagne reste ouverte longtemps.', { count: days });
}

export function retentionLabel(months: number | null): string {
  return months === null ? tr('Jusqu’à l’effacement de la personne') : tr('{count, plural, one {# mois} other {# mois}}', { count: months });
}

/** True when going from `before` to `after` shortens how long results stay attached to people (or limits an unlimited keeping): older campaigns are then pseudonymised for good. */
export function shortensRetention(before: number | null, after: number | null): boolean {
  return after !== null && (before === null || after < before);
}

export type ExportSummary = { exportedAt: string | null; organization: boolean; members: number; employees: number; groups: number; campaigns: number; trainingAssignments: number };

/** What an export really contained, counted from the file the API returned. Null when the answer is not the expected shape (it is then not presented as an export). */
export function summariseExport(data: unknown): ExportSummary | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  const count = (v: unknown): number | null => (Array.isArray(v) ? v.length : null);
  const members = count(d.members), employees = count(d.employees), groups = count(d.groups), campaigns = count(d.campaigns), trainingAssignments = count(d.trainingAssignments);
  if (members === null || employees === null || groups === null || campaigns === null || trainingAssignments === null) return null;
  return { exportedAt: typeof d.exportedAt === 'string' ? d.exportedAt : null, organization: Boolean(d.organization && typeof d.organization === 'object'), members, employees, groups, campaigns, trainingAssignments };
}

export function exportFileName(organizationName: string | undefined, now: Date): string {
  return `export-${(organizationName ?? 'organisation').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${now.toISOString().slice(0, 10)}.json`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return tr('{count} o', { count: bytes });
  if (bytes < 1024 * 1024) return tr('{count} Ko', { count: Math.round(bytes / 1024) });
  return tr('{count} Mo', { count: (Math.round((bytes / (1024 * 1024)) * 10) / 10).toString().replace('.', ',') });
}

/** Whole days from `now` to `iso`, never below zero (a day started counts as a day left). */
export function daysUntil(iso: string, now: Date): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now.getTime()) / 86_400_000));
}

/** Share of the whole grace period already elapsed, 0–1, from the request and the earliest deletion date. */
export function graceElapsed(requestedAt: string, scheduledAt: string, now: Date): number {
  const start = new Date(requestedAt).getTime();
  const end = new Date(scheduledAt).getTime();
  if (!(end > start)) return 1;
  return Math.min(1, Math.max(0, (now.getTime() - start) / (end - start)));
}

export type ExposureProgress = { eligible: number; checked: number; unavailable: number; pending: number };
export type ExposureProgressView = { state: 'none' | 'running' | 'partial' | 'done'; checkedPct: number; unavailablePct: number; pendingPct: number };

/** The scan's progress as the API counts it (eligible = checked + unavailable + pending). `unavailable` is a provider that did not answer — never counted as clean. */
export function exposureProgressView(p: ExposureProgress | null): ExposureProgressView {
  if (!p || p.eligible <= 0) return { state: 'none', checkedPct: 0, unavailablePct: 0, pendingPct: 0 };
  const pct = (n: number) => Math.round((n / p.eligible) * 1000) / 10;
  const state = p.pending > 0 ? 'running' : p.unavailable > 0 ? 'partial' : 'done';
  return { state, checkedPct: pct(p.checked), unavailablePct: pct(p.unavailable), pendingPct: pct(p.pending) };
}

/** The delay between the request and the earliest date the Humely team may carry the deletion out (api/src/organizations/deletion-schedule.ts). */
export const DELETION_GRACE_DAYS = 30;
