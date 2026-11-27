/**
 * The maturity of each group over time — PURE, so the confidentiality rules of a curve can be tested alone (Jest cannot load the Nest service).
 *
 * A curve is a series of aggregates, so it follows the same rules as the aggregates it is made of:
 *  - a group that is hidden TODAY (too few measured people, or deducible by difference) has no curve at all: it is not even listed;
 *  - a past day measured on fewer people than the threshold is not a point (the curve would be those people) — the same rule as the group's own series in the overview;
 *  - a day flagged `suppressed` when it was calculated is not a point either, and a day without a score is not a point (a missing measure is never drawn as 0).
 * Only the maturity (100 − risk index) and its date leave: no count of measured people, no name, no rate.
 */

import { maturityOf } from './engine/behaviors';

export type GroupHistoryRow = { groupId: string; date: string; score: number | null; measured: number; suppressed: boolean };
export type GroupHistoryPoint = { date: string; maturity: number };
export type GroupHistorySeries = { groupId: string; points: GroupHistoryPoint[] };

export function buildGroupsHistory(rows: GroupHistoryRow[], visibleGroupIds: ReadonlySet<string>, minGroupSize: number): GroupHistorySeries[] {
  const byGroup = new Map<string, Map<string, number>>();
  for (const row of rows) {
    if (!visibleGroupIds.has(row.groupId)) continue;
    if (row.suppressed || row.score === null || row.measured < minGroupSize) continue;
    const maturity = maturityOf(row.score);
    if (maturity === null) continue;
    const days = byGroup.get(row.groupId) ?? new Map<string, number>();
    days.set(row.date, maturity);
    byGroup.set(row.groupId, days);
  }
  return [...byGroup.entries()]
    .map(([groupId, days]) => ({ groupId, points: [...days.entries()].map(([date, maturity]) => ({ date, maturity })).sort((a, b) => a.date.localeCompare(b.date)) }))
    .sort((a, b) => a.groupId.localeCompare(b.groupId));
}
