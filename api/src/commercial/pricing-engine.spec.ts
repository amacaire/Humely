import { PRICE_BOOKS, SELF_SERVE_PLAN_IDS, type SelfServePlanId } from './catalog';
import { HARD_MAX_EMPLOYEES, clampEmployees, marginalMonthlyCents, quote, seatChangeImpact, tierLines } from './pricing-engine';

const eur = (n: number) => Math.round(n * 100);

describe('commercial/pricing-engine — v1 (the live flat grid) reproduces today\'s prices exactly', () => {
  it('prices the per-person rate above the floor, monthly', () => {
    expect(quote({ plan: 'essentiel', employees: 50, billing: 'monthly', bookVersion: 'v1' }).chargeCents).toBe(eur(100));
    expect(quote({ plan: 'pro', employees: 50, billing: 'monthly', bookVersion: 'v1' }).chargeCents).toBe(eur(200));
  });
  it('applies the floor below break-even and only there', () => {
    expect(quote({ plan: 'essentiel', employees: 1, billing: 'monthly', bookVersion: 'v1' })).toMatchObject({ chargeCents: eur(39), floorApplied: true });
    expect(quote({ plan: 'pro', employees: 19, billing: 'monthly', bookVersion: 'v1' })).toMatchObject({ chargeCents: eur(79), floorApplied: true });
    expect(quote({ plan: 'pro', employees: 20, billing: 'monthly', bookVersion: 'v1' })).toMatchObject({ chargeCents: eur(80), floorApplied: false });
  });
  it('bills 10 months for 12 when annual', () => {
    const q = quote({ plan: 'essentiel', employees: 50, billing: 'annual', bookVersion: 'v1' });
    expect(q.chargeCents).toBe(eur(1000));
    expect(q.displayMonthlyCents).toBe(Math.round(eur(1000) / 12));
    expect(q.annualSavingsCents).toBe(eur(200));
    expect(q.yearTotalCents).toBe(eur(1000));
  });
});

describe('commercial/pricing-engine — v2-proposed (graduated), checked at every threshold', () => {
  const book = (plan: SelfServePlanId, employees: number) => quote({ plan, employees, billing: 'monthly', bookVersion: 'v2-proposed' }).baseMonthlyCents;

  it('Pro: just before, at and just after each threshold', () => {
    expect(book('pro', 50)).toBe(eur(200));
    expect(book('pro', 51)).toBe(eur(200 + 3.4));
    expect(book('pro', 200)).toBe(eur(200 + 150 * 3.4));
    expect(book('pro', 201)).toBe(eur(200 + 150 * 3.4 + 2.8));
    expect(book('pro', 500)).toBe(eur(200 + 510 + 300 * 2.8));
    expect(book('pro', 501)).toBe(eur(200 + 510 + 840 + 2.8)); // past the last tier: priced at the last tier's rate (never free); it is a quote anyway
  });
  it('Essentiel: thresholds', () => {
    expect(book('essentiel', 50)).toBe(eur(100));
    expect(book('essentiel', 51)).toBe(eur(101.7));
    expect(book('essentiel', 200)).toBe(eur(100 + 150 * 1.7));
    expect(book('essentiel', 500)).toBe(eur(775));
  });
  it('respects the monthly floors (29 € / 59 €) and releases them exactly at break-even', () => {
    expect(book('essentiel', 1)).toBe(eur(29));
    expect(book('essentiel', 14)).toBe(eur(29));
    expect(book('essentiel', 15)).toBe(eur(30));
    expect(book('pro', 14)).toBe(eur(59));
    expect(book('pro', 15)).toBe(eur(60));
  });
  it('flags a headcount above the self-serve ceiling as a quote, and still computes nothing misleading', () => {
    expect(quote({ plan: 'pro', employees: 500, billing: 'monthly', bookVersion: 'v2-proposed' }).quoteOnly).toBe(false);
    expect(quote({ plan: 'pro', employees: 501, billing: 'monthly', bookVersion: 'v2-proposed' }).quoteOnly).toBe(true);
  });
  it('line items add up to the raw monthly amount', () => {
    const q = quote({ plan: 'pro', employees: 730, billing: 'monthly', bookVersion: 'v2-proposed' });
    expect(q.lines.reduce((s, l) => s + l.count, 0)).toBe(730);
    expect(q.lines.reduce((s, l) => s + l.subtotalCents, 0)).toBe(q.rawMonthlyCents);
    expect(q.lines.map((l) => [l.from, l.to])).toEqual([[1, 50], [51, 200], [201, 500], [501, 730]]);
  });
});

describe('commercial/pricing-engine — invariants over every headcount and every book', () => {
  for (const version of Object.keys(PRICE_BOOKS)) {
    for (const plan of SELF_SERVE_PLAN_IDS) {
      it(`${version}/${plan}: adding one person never lowers the bill (1…${HARD_MAX_EMPLOYEES})`, () => {
        let last = 0;
        for (let n = 1; n <= HARD_MAX_EMPLOYEES; n += 1) {
          const monthly = quote({ plan, employees: n, billing: 'monthly', bookVersion: version }).baseMonthlyCents;
          if (monthly < last) throw new Error(`${version}/${plan}: bill falls from ${last} to ${monthly} at ${n}`);
          last = monthly;
        }
      });
      it(`${version}/${plan}: the annual charge is exactly the billed months × the monthly base, and never above 12 monthly payments`, () => {
        for (const n of [1, 7, 14, 15, 49, 50, 51, 199, 200, 201, 499, 500, 501, 999, 1000, 1001, 5000]) {
          const m = quote({ plan, employees: n, billing: 'monthly', bookVersion: version });
          const a = quote({ plan, employees: n, billing: 'annual', bookVersion: version });
          expect(a.chargeCents).toBe(m.baseMonthlyCents * a.billedMonths * 1);
          expect(a.chargeCents).toBeLessThanOrEqual(m.baseMonthlyCents * 12);
          expect(Number.isInteger(a.chargeCents)).toBe(true);
        }
      });
    }
  }
  it('the marginal price of the next person is never negative', () => {
    for (const n of [1, 14, 15, 50, 51, 200, 201, 500, 501, 999]) expect(marginalMonthlyCents('pro', n, 'v2-proposed')).toBeGreaterThanOrEqual(0);
  });
});

describe('commercial/pricing-engine — hostile input and tier edge cases', () => {
  it('clamps a hostile or malformed headcount', () => {
    expect(clampEmployees(-5)).toBe(1);
    expect(clampEmployees(0)).toBe(1);
    expect(clampEmployees(NaN)).toBe(1);
    expect(clampEmployees('abc')).toBe(1);
    expect(clampEmployees(12.6)).toBe(13);
    expect(clampEmployees(999_999_999)).toBe(HARD_MAX_EMPLOYEES);
    expect(quote({ plan: 'essentiel', employees: 999_999_999, billing: 'monthly', bookVersion: 'v1' }).chargeCents).toBe(eur(10_000 * 2));
  });
  it('rejects an unknown plan instead of charging something', () => {
    expect(() => quote({ plan: 'enterprise' as never, employees: 5, billing: 'monthly' })).toThrow('Offre inconnue');
  });
  it('prices the remainder of a grid that stops short at its last rate (never free)', () => {
    const lines = tierLines([{ upTo: 10, unitCents: 100 }], 15);
    expect(lines.reduce((s, l) => s + l.subtotalCents, 0)).toBe(1500);
  });
  it('seat change impact: the difference between two headcounts on the same plan', () => {
    const i = seatChangeImpact({ plan: 'pro', billing: 'monthly', fromEmployees: 50, toEmployees: 60, bookVersion: 'v2-proposed' });
    expect(i.monthlyDeltaCents).toBe(eur(34));
    const annual = seatChangeImpact({ plan: 'pro', billing: 'annual', fromEmployees: 50, toEmployees: 60, bookVersion: 'v2-proposed' });
    expect(annual.chargeDeltaCents).toBe(eur(340));
  });
  it('an unknown or missing book version falls back to the active book instead of crashing a billing page', () => {
    expect(quote({ plan: 'pro', employees: 10, billing: 'monthly', bookVersion: 'nope' }).bookVersion).toBe('v1');
    expect(quote({ plan: 'pro', employees: 10, billing: 'monthly' }).bookVersion).toBe('v1');
  });
});
