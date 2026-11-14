import { ORGANIZATION_ID, countIsRevealing, evaluateSuppression, isBelowThreshold, type AggregateMembers } from './privacy-guard';

const people = (from: number, to: number) => new Set(Array.from({ length: to - from + 1 }, (_, i) => `p${from + i}`));
const agg = (id: string, from: number, to: number): AggregateMembers => ({ id, members: people(from, to) });
const org = (n: number): AggregateMembers => agg(ORGANIZATION_ID, 1, n);
const verdict = (map: ReturnType<typeof evaluateSuppression>, id: string) => map.get(id)!;

describe('too few measured people', () => {
  it('hides the organisation itself: one measured person must never be « the organisation score »', () => {
    const v = evaluateSuppression(org(1), [], 5);
    expect(verdict(v, ORGANIZATION_ID)).toEqual({ suppressed: true, reason: 'TOO_FEW' });
    expect(verdict(evaluateSuppression(org(4), [], 5), ORGANIZATION_ID).suppressed).toBe(true);
  });

  it('shows the organisation from the threshold on', () => {
    expect(verdict(evaluateSuppression(org(5), [], 5), ORGANIZATION_ID)).toEqual({ suppressed: false, reason: null });
  });

  it('hides a group below the threshold and keeps an unrelated one', () => {
    const v = evaluateSuppression(org(40), [agg('small', 1, 4), agg('big', 10, 29)], 5);
    expect(verdict(v, 'small')).toEqual({ suppressed: true, reason: 'TOO_FEW' });
    expect(verdict(v, 'big').suppressed).toBe(false);
  });
});

describe('deduction by difference', () => {
  it('rebuilds nothing: organisation of 12, group of 7 visible → the 5 left over would be exposed, so the group is hidden', () => {
    const v = evaluateSuppression(org(12), [agg('g7', 1, 7)], 6);
    expect(verdict(v, ORGANIZATION_ID).suppressed).toBe(false);
    expect(verdict(v, 'g7')).toEqual({ suppressed: true, reason: 'COMPLEMENT' });
  });

  it('also protects the case where the second group is already hidden (5 people) and the first is visible (7)', () => {
    const v = evaluateSuppression(org(12), [agg('g7', 1, 7), agg('g5', 8, 12)], 6);
    expect(verdict(v, 'g5')).toEqual({ suppressed: true, reason: 'TOO_FEW' });
    expect(verdict(v, 'g7')).toEqual({ suppressed: true, reason: 'COMPLEMENT' });
  });

  it('is fine when the leftover is large enough', () => {
    const v = evaluateSuppression(org(40), [agg('g10', 1, 10)], 5);
    expect(verdict(v, 'g10').suppressed).toBe(false);
  });

  it('applies to a group inside a bigger group', () => {
    const v = evaluateSuppression(org(100), [agg('dept', 1, 20), agg('team', 1, 17)], 5);
    // dept − team = 3 people (< 5): the smaller one goes.
    expect(verdict(v, 'team')).toEqual({ suppressed: true, reason: 'COMPLEMENT' });
    expect(verdict(v, 'dept').suppressed).toBe(false);
  });

  it('applies to two groups that together make the organisation (inclusion–exclusion)', () => {
    // org = 1..20, A = 1..12, B = 9..20 → A ∩ B = 9..12, A − B = 1..8 (8), B − A = 13..20 (8): large, nothing to hide.
    expect(Object.values(Object.fromEntries(evaluateSuppression(org(20), [agg('A', 1, 12), agg('B', 9, 20)], 5))).some((x) => x.suppressed)).toBe(false);
    // A = 1..18, B = 3..20: A − B = {1,2} and the union is the organisation → B goes; then A is inside the organisation with 2 people left over → A goes too.
    const v = evaluateSuppression(org(20), [agg('A', 1, 18), agg('B', 3, 20)], 5);
    expect(verdict(v, 'B')).toEqual({ suppressed: true, reason: 'COMPLEMENT' });
    expect(verdict(v, 'A')).toEqual({ suppressed: true, reason: 'COMPLEMENT' });
    expect(verdict(v, ORGANIZATION_ID).suppressed).toBe(false);
  });

  it('leaves overlapping groups alone when nothing can be deduced', () => {
    // Overlapping but neither nested nor making up another displayed set.
    const v = evaluateSuppression(org(60), [agg('A', 1, 20), agg('B', 15, 34)], 5);
    expect(verdict(v, 'A').suppressed).toBe(false);
    expect(verdict(v, 'B').suppressed).toBe(false);
  });

  it('is deterministic: same input, same hiding, and never the organisation', () => {
    const run = () => evaluateSuppression(org(12), [agg('b', 1, 7), agg('a', 1, 7)], 6);
    const first = run();
    expect([...first.entries()].map(([k, x]) => `${k}:${x.suppressed}`).sort()).toEqual([...run().entries()].map(([k, x]) => `${k}:${x.suppressed}`).sort());
    expect(verdict(first, ORGANIZATION_ID).suppressed).toBe(false);
  });
});

describe('counts of people', () => {
  it('reveals when the count or what is left of the population is a few people', () => {
    expect(countIsRevealing(3, 40, 5)).toBe(true);
    expect(countIsRevealing(10, 40, 5)).toBe(false);
    expect(countIsRevealing(38, 40, 5)).toBe(true); // 2 people are left out: they can be told apart
    expect(countIsRevealing(40, 40, 5)).toBe(false); // everybody: nobody is singled out
    expect(countIsRevealing(0, 40, 5)).toBe(false);
  });
});

describe('stored rows read by other modules', () => {
  it('uses the stored flag AND the current threshold', () => {
    expect(isBelowThreshold({ suppressed: false, measuredCount: 8 }, 5)).toBe(false);
    expect(isBelowThreshold({ suppressed: false, measuredCount: 8 }, 10)).toBe(true);
    expect(isBelowThreshold({ suppressed: true, measuredCount: 50 }, 5)).toBe(true);
  });
});
