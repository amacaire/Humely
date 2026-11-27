// Display model of the « Évolution » section of the Groupes page — PURE (no React, no fetch).
//
// It draws what the server publishes and nothing else: every point is a measure the server released for a group that may be shown today. It computes no trend and
// no « progress » of its own — the word « Évolution » of the comparison is the model's, and this section never contradicts it with a second verdict. It follows the
// same rules as the organisation's curve (lib/risk-dashboard.ts): the horizontal axis is the chosen WINDOW (empty months stay empty), the line is cut where more than
// three weeks separate two measures, a series with few measures is dashed and said to be fragile, and a single measure is a dot, not a line.

import type { GroupsHistory, MasteryBand } from './risk';
import { maturityBandOf } from './risk';
import { GAP_DAYS, PERIOD_DAYS, RELIABLE_POINTS, formatDay, instantOf } from './risk-dashboard';

const DAY_MS = 86_400_000;

export type HistoryPoint = { date: string; value: number; band: MasteryBand; /** 0..1 along the window. */ t: number };

export type GroupSeries = {
  groupId: string;
  name: string;
  points: HistoryPoint[];
  /** Runs of consecutive point indexes; a gap of more than GAP_DAYS starts a new run. */
  runs: number[][];
  /** Too few measures to call it a trend: drawn dashed. */
  lowSample: boolean;
};

export type HistoryModel = {
  windowStart: string;
  windowEnd: string;
  series: GroupSeries[];
  /** Series with at least two measures — the ones that are a line. */
  lines: number;
  empty: boolean;
};

const dayString = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** `groups` is the page's own list of comparable groups (name and order come from the overview): a group the history does not know has an empty series, never a made-up one. */
export function buildHistoryModel(history: GroupsHistory | undefined, groups: Array<{ groupId: string; name: string }>): HistoryModel {
  const empty: HistoryModel = { windowStart: '', windowEnd: '', series: [], lines: 0, empty: true };
  if (!history || !history.to) return empty;
  const end = instantOf(history.to);
  const start = end - PERIOD_DAYS[history.period] * DAY_MS;
  const t = (ms: number) => Math.min(1, Math.max(0, (ms - start) / (end - start)));
  const byId = new Map(history.groups.map((g) => [g.groupId, g.points]));

  const series: GroupSeries[] = groups.map((g) => {
    const points: HistoryPoint[] = (byId.get(g.groupId) ?? [])
      .filter((p) => Number.isFinite(p.maturity) && instantOf(p.date) >= start && instantOf(p.date) <= end)
      .sort((a, b) => instantOf(a.date) - instantOf(b.date))
      .map((p) => ({ date: p.date, value: p.maturity, band: maturityBandOf(p.maturity), t: t(instantOf(p.date)) }));
    const runs: number[][] = points.length ? [[0]] : [];
    for (let i = 1; i < points.length; i += 1) {
      const gap = (instantOf(points[i].date) - instantOf(points[i - 1].date)) / DAY_MS;
      if (gap > GAP_DAYS) runs.push([i]);
      else runs[runs.length - 1].push(i);
    }
    return { groupId: g.groupId, name: g.name, points, runs, lowSample: points.length < RELIABLE_POINTS };
  });
  const lines = series.filter((s) => s.points.length >= 2).length;
  return { windowStart: dayString(start), windowEnd: dayString(end), series, lines, empty: lines === 0 };
}

/**
 * The group shown in colour. The one the reader chose when it still has something to draw; otherwise the group with the lowest maturity that has a line (that is
 * where a manager looks first); otherwise the first with any measure.
 */
export function pickFocus(model: HistoryModel, preferred: string | null, lowestFirstIds: string[]): string | null {
  const has = (id: string, min: number) => (model.series.find((s) => s.groupId === id)?.points.length ?? 0) >= min;
  if (preferred && has(preferred, 1)) return preferred;
  return lowestFirstIds.find((id) => has(id, 2)) ?? lowestFirstIds.find((id) => has(id, 1)) ?? null;
}

/** The text equivalent of one series — what a screen reader gets instead of the picture. */
export function seriesSummary(series: GroupSeries): string {
  const n = series.points.length;
  if (n === 0) return `${series.name} : aucune mesure sur la période.`;
  const last = series.points[n - 1];
  if (n === 1) return `${series.name} : une seule mesure sur la période, ${last.value} sur 100 le ${formatDay(last.date)}.`;
  const first = series.points[0];
  const values = series.points.map((p) => p.value);
  return `${series.name} : ${n} mesures du ${formatDay(first.date)} au ${formatDay(last.date)}, de ${first.value} à ${last.value} sur 100, entre ${Math.min(...values)} et ${Math.max(...values)}.`;
}

export const measuresText = (n: number) => (n === 0 ? 'Aucune mesure' : n === 1 ? '1 mesure' : `${n} mesures`);
