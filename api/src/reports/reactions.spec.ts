import { partitionIsExclusive, reactionPartitionOf, REACTION_ORDER } from './reactions';
import { computeBehaviorBreakdown, computeReactionDetail } from '../campaigns/campaign-funnel';
import { recipientsOf } from './pdf/fixtures';

const campaign = (spread: Parameters<typeof recipientsOf>[0]['spread'], recipients = 40, landing = true) => ({ id: 'c', name: 'C', startedAt: '2026-10-01T10:00:00Z', landing, recipients, spread });

describe('reaction partition — exclusive, accounts for every send and every report', () => {
  it('the six categories always add up to the sends', () => {
    const rows = recipientsOf(campaign({ reportedFirst: 4, clickedThenReported: 3, clicked: 7, submittedThenReported: 2, submitted: 1, openedOnly: 10 }));
    const p = reactionPartitionOf(computeBehaviorBreakdown(rows), computeReactionDetail(rows))!;
    expect(p.total).toBe(40);
    expect(partitionIsExclusive(p)).toBe(true);
    expect(p.categories.map((c) => c.key)).toEqual(REACTION_ORDER);
    expect(Object.fromEntries(p.categories.map((c) => [c.key, c.count]))).toEqual({
      REPORTED_FIRST: 4, NO_ACTION: 40 - 4 - 3 - 7 - 2 - 1, CLICKED_THEN_REPORTED: 3, CLICKED: 7, SUBMITTED_THEN_REPORTED: 2, SUBMITTED: 1,
    });
  });

  it('reports are accounted for exactly: before a click + after a click + after a submission', () => {
    const rows = recipientsOf(campaign({ reportedFirst: 5, clickedThenReported: 3, submittedThenReported: 2, clicked: 4 }));
    const p = reactionPartitionOf(computeBehaviorBreakdown(rows), computeReactionDetail(rows))!;
    const reportsInRows = rows.filter((r) => r.reported).length;
    expect(p.reportsFromDetail).toBe(reportsInRows);
    const byKey = (k: string) => p.categories.find((c) => c.key === k)!.count;
    expect(byKey('REPORTED_FIRST') + byKey('CLICKED_THEN_REPORTED') + byKey('SUBMITTED_THEN_REPORTED')).toBe(reportsInRows);
  });

  it('a person who clicked, typed their credentials, then reported is in ONE category: "Saisie, puis signalement"', () => {
    const rows = recipientsOf(campaign({ submittedThenReported: 1 }, 1));
    const p = reactionPartitionOf(computeBehaviorBreakdown(rows), computeReactionDetail(rows))!;
    expect(p.categories.filter((c) => c.count > 0).map((c) => c.key)).toEqual(['SUBMITTED_THEN_REPORTED']);
  });

  it('property: for many random compositions, exclusivity and report reconciliation hold', () => {
    let seed = 7;
    const rnd = (max: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % (max + 1); };
    for (let run = 0; run < 200; run += 1) {
      const n = 1 + rnd(120);
      const parts = [rnd(10), rnd(10), rnd(10), rnd(10), rnd(10), rnd(10)];
      const sum = parts.reduce((a, b) => a + b, 0);
      const scale = sum > n ? n / sum : 1;
      const [a, b, c, d, e, f] = parts.map((x) => Math.floor(x * scale));
      const rows = recipientsOf(campaign({ reportedFirst: a, clickedThenReported: b, clicked: c, submittedThenReported: d, submitted: e, openedOnly: f }, n));
      const p = reactionPartitionOf(computeBehaviorBreakdown(rows), computeReactionDetail(rows))!;
      expect(p.categories.reduce((s, x) => s + x.count, 0)).toBe(n);
      expect(p.categories.every((x) => x.count >= 0)).toBe(true);
      expect(p.reportsFromDetail).toBe(rows.filter((r) => r.reported).length);
    }
  });

  it('an archive without the detail is partitioned with the categories it supports and flagged legacy — never recomputed', () => {
    const rows = recipientsOf(campaign({ reportedFirst: 4, clickedThenReported: 3, clicked: 7, submitted: 1 }));
    const p = reactionPartitionOf(computeBehaviorBreakdown(rows), null)!;
    expect(p.legacy).toBe(true);
    expect(p.reportsFromDetail).toBeNull();
    expect(partitionIsExclusive(p)).toBe(true);
    expect(p.categories.find((c) => c.key === 'CLICKED')!.count).toBe(10); // the 3 who reported later are still counted with the clicks
  });

  it('inconsistent detail (larger than its bucket) is clamped, so the partition still adds up', () => {
    const p = reactionPartitionOf({ REPORTED: 1, CLICKED_OR_VISITED: 2, SUBMITTED: 1, IGNORED: 3, OPENED_ONLY: 0 }, { reportedFirst: 1, reportedAfterClick: 9, reportedAfterSubmit: 9 })!;
    expect(partitionIsExclusive(p)).toBe(true);
    expect(p.categories.every((c) => c.count >= 0)).toBe(true);
  });

  it('no send, no partition', () => {
    expect(reactionPartitionOf({}, null)).toBeNull();
    expect(reactionPartitionOf(null, null)).toBeNull();
    expect(reactionPartitionOf({ IGNORED: 0 }, null)).toBeNull();
  });
});
