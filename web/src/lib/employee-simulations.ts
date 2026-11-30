import { tx } from './i18n';

// What the « Simulations » tab of a profile may honestly say about the simulations a person received. Pure, so the rules are tested.
// The record holds ONE row per (campaign, person) with the furthest step the tracking saw: sent, opened, clicked or reported. It does not
// hold timestamps for each step, so no delay, no sequence and no rate is derived here — only counts of what was recorded.

export type SimulationRow = { campaignId: string; campaignName: string; status: string; sentAt: string | null };

/** `none` = sent, and no opening or click was recorded (which is not proof that the message was not read: opens depend on images being loaded). */
export type Outcome = 'reported' | 'clicked' | 'opened' | 'none' | 'pending' | 'failed' | 'unknown';

const OUTCOME_OF: Record<string, Outcome> = { REPORTED: 'reported', CLICKED: 'clicked', OPENED: 'opened', SENT: 'none', DELIVERED: 'none', PENDING: 'pending', FAILED: 'failed' };
export const outcomeOf = (status: string): Outcome => OUTCOME_OF[status] ?? 'unknown';

/** The outcomes of a simulation that did reach the person, in the order they are told (what matters most first). */
export const RECEIVED_OUTCOMES = ['clicked', 'reported', 'opened', 'none'] as const satisfies readonly Outcome[];
export type ReceivedOutcome = (typeof RECEIVED_OUTCOMES)[number];
export const isReceived = (o: Outcome): o is ReceivedOutcome => (RECEIVED_OUTCOMES as readonly Outcome[]).includes(o);

export const OUTCOME_LABELS: Record<Outcome, string> = {
  clicked: tx('A cliqué'), reported: tx('A signalé'), opened: tx('Ouvert'), none: tx('Sans interaction'),
  pending: tx('En attente d’envoi'), failed: tx('Échec d’envoi'), unknown: tx('Statut inconnu'),
};

export type SimulationSummary = { received: number; counts: Record<Outcome, number>; notReceived: number };

/** Counts per outcome. « Reçues » are the simulations that were really sent: waiting or failed ones are counted apart, never as received. */
export function summarize(rows: SimulationRow[]): SimulationSummary {
  const counts: Record<Outcome, number> = { clicked: 0, reported: 0, opened: 0, none: 0, pending: 0, failed: 0, unknown: 0 };
  for (const row of rows) counts[outcomeOf(row.status)] += 1;
  const received = counts.clicked + counts.reported + counts.opened + counts.none;
  return { received, counts, notReceived: rows.length - received };
}

export type MonthGroup = { key: string; date: Date | null; rows: SimulationRow[]; received: number; clicked: number };

/** « 2026-11 » in the reader's calendar, or `none` for a simulation that has no send date yet. */
export function monthKey(iso: string | null): string {
  if (!iso) return 'none';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'none' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const time = (row: SimulationRow) => (row.sentAt ? new Date(row.sentAt).getTime() : Number.NEGATIVE_INFINITY);

/** Newest first (or oldest first), undated ones last; ties keep their name order so the list never shuffles between renders. */
export function sortRows(rows: SimulationRow[], order: 'recent' | 'oldest' = 'recent'): SimulationRow[] {
  const sign = order === 'recent' ? -1 : 1;
  return [...rows].sort((a, b) => {
    const dated = Number(!!b.sentAt) - Number(!!a.sentAt);
    if (dated !== 0) return dated;
    return sign * (time(a) - time(b)) || a.campaignName.localeCompare(b.campaignName) || a.campaignId.localeCompare(b.campaignId);
  });
}

export function groupByMonth(rows: SimulationRow[], order: 'recent' | 'oldest' = 'recent'): MonthGroup[] {
  const groups = new Map<string, SimulationRow[]>();
  for (const row of sortRows(rows, order)) groups.set(monthKey(row.sentAt), [...(groups.get(monthKey(row.sentAt)) ?? []), row]);
  return [...groups.entries()].map(([key, list]) => {
    const s = summarize(list);
    return { key, date: key === 'none' ? null : new Date(Number(key.slice(0, 4)), Number(key.slice(5)) - 1, 1), rows: list, received: s.received, clicked: s.counts.clicked };
  });
}

/** By simulation name (accents and case ignored) and by outcome. */
export function filterRows(rows: SimulationRow[], { query = '', outcome = null }: { query?: string; outcome?: Outcome | null }): SimulationRow[] {
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase();
  const q = fold(query.trim());
  return rows.filter((r) => (outcome === null || outcomeOf(r.status) === outcome) && (q === '' || fold(r.campaignName).includes(q)));
}

export type TrendMonth = { key: string; date: Date; counts: Record<ReceivedOutcome, number>; total: number };

/** The received simulations per month, oldest to newest, over the last `max` months that have any — the evolution as counts, never as a rate. */
export function trend(rows: SimulationRow[], max = 12): TrendMonth[] {
  const months = new Map<string, TrendMonth>();
  for (const row of rows) {
    const outcome = outcomeOf(row.status);
    const key = monthKey(row.sentAt);
    if (!isReceived(outcome) || key === 'none') continue;
    const month = months.get(key) ?? { key, date: new Date(Number(key.slice(0, 4)), Number(key.slice(5)) - 1, 1), counts: { clicked: 0, reported: 0, opened: 0, none: 0 }, total: 0 };
    month.counts[outcome] += 1;
    month.total += 1;
    months.set(key, month);
  }
  return [...months.values()].sort((a, b) => a.key.localeCompare(b.key)).slice(-max);
}

/** The first `limit` rows across the month groups (a month is cut where the limit falls, later months are dropped), so « Afficher la suite » continues exactly where the list stopped. */
export function takeRows(groups: MonthGroup[], limit: number): Array<MonthGroup & { shown: SimulationRow[] }> {
  let left = Math.max(0, limit);
  const out: Array<MonthGroup & { shown: SimulationRow[] }> = [];
  for (const group of groups) {
    if (left <= 0) break;
    const shown = group.rows.slice(0, left);
    left -= shown.length;
    out.push({ ...group, shown });
  }
  return out;
}
