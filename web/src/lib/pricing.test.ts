import { describe, expect, it } from 'vitest';
import { BILLED_MONTHS_ANNUAL, PRICING_PLANS, clampEmployees, estimatePrice } from './pricing';

describe('clampEmployees', () => {
  it('rounds to the nearest integer', () => {
    expect(clampEmployees(24.4)).toBe(24);
    expect(clampEmployees(24.6)).toBe(25);
  });
  it('clamps below the minimum up to 1', () => {
    expect(clampEmployees(0)).toBe(1);
    expect(clampEmployees(-5)).toBe(1);
  });
  it('clamps above the maximum down to 10 000', () => {
    expect(clampEmployees(50_000)).toBe(10_000);
  });
  it('falls back to the minimum for non-finite input', () => {
    expect(clampEmployees(NaN)).toBe(1);
    expect(clampEmployees(Infinity)).toBe(1);
  });
});

describe('estimatePrice — Essentiel (2€/employee, 39€ minimum)', () => {
  it('applies the monthly minimum below the break-even headcount (39€ / 2€ = 19.5 employees)', () => {
    const r = estimatePrice('essentiel', 10, 'monthly');
    expect(r.rawMonthly).toBe(20); // 10 × 2€
    expect(r.minimumApplied).toBe(true);
    expect(r.baseMonthly).toBe(39);
    expect(r.displayMonthly).toBe(39);
  });

  it('switches to the per-employee rate once it exceeds the minimum', () => {
    const r = estimatePrice('essentiel', 25, 'monthly');
    expect(r.rawMonthly).toBe(50); // 25 × 2€
    expect(r.minimumApplied).toBe(false);
    expect(r.baseMonthly).toBe(50);
  });

  it('is continuous exactly at the break-even headcount (no price jump at the boundary)', () => {
    // 39€ / 2€ = 19.5, so 19 is still under the minimum and 20 is just over it.
    const under = estimatePrice('essentiel', 19, 'monthly');
    const over = estimatePrice('essentiel', 20, 'monthly');
    expect(under.baseMonthly).toBe(39); // minimum still applies (19 × 2 = 38 < 39)
    expect(over.baseMonthly).toBe(40); // 20 × 2 = 40 > 39, minimum no longer applies
  });
});

describe('estimatePrice — annual billing (2 months offered, 10 billed)', () => {
  it('charges exactly 10× the monthly rate once, for 12 months of service', () => {
    const r = estimatePrice('pro', 50, 'annual');
    expect(r.baseMonthly).toBe(200); // 50 × 4€, above the 79€ minimum
    expect(r.chargePerCycle).toBe(200 * BILLED_MONTHS_ANNUAL);
    expect(r.annualTotal).toBe(200 * 10);
  });

  it('shows a true average monthly rate strictly lower than the monthly-billing rate', () => {
    const r = estimatePrice('pro', 50, 'annual');
    // 200 × 10 / 12 = 166.67, not 200 — the saving must be visible in the headline number itself.
    // The monthly equivalent is a display figure in whole cents (166,67 €); the annual CHARGE stays exact (2 000 €).
    expect(r.displayMonthly).toBe(166.67);
    expect(r.displayMonthly).toBeLessThan(r.baseMonthly);
  });

  it('computes annual savings as exactly 2 months of the base monthly rate', () => {
    const r = estimatePrice('pro', 50, 'annual');
    expect(r.annualSavings).toBeCloseTo(200 * 2, 5);
  });

  it('still shows the potential annual saving while monthly billing is selected (the incentive to switch)', () => {
    const r = estimatePrice('pro', 50, 'monthly');
    expect(r.annualSavings).toBeCloseTo(200 * 2, 5); // same 2-months-free figure as when annual is selected
    expect(r.displayMonthly).toBe(r.baseMonthly); // but the headline price itself isn't discounted until you switch
  });
});

describe('estimatePrice — per-employee figure reflects the minimum when it applies', () => {
  it('is higher than the nominal per-employee rate when the minimum is in effect', () => {
    const r = estimatePrice('essentiel', 5, 'monthly');
    expect(r.perEmployeePerMonth).toBeCloseTo(39 / 5, 5); // not the nominal 2€
    expect(r.perEmployeePerMonth).toBeGreaterThan(2);
  });

  it('equals the nominal per-employee rate once headcount clears the minimum', () => {
    const r = estimatePrice('essentiel', 100, 'monthly');
    expect(r.perEmployeePerMonth).toBeCloseTo(2, 5);
  });
});

describe('estimatePrice — unknown plan', () => {
  it('throws rather than silently falling back to a plan', () => {
    // @ts-expect-error deliberately passing an invalid plan id
    expect(() => estimatePrice('enterprise', 10, 'monthly')).toThrow();
  });
});

describe('PRICING_PLANS', () => {
  it('has exactly the three self-serve plans, each with a positive rate and minimum', () => {
    expect(PRICING_PLANS.map((p) => p.id)).toEqual(['essentiel', 'pro', 'entreprise']);
    for (const plan of PRICING_PLANS) {
      expect(plan.perEmployee).toBeGreaterThan(0);
      expect(plan.minimum).toBeGreaterThan(0);
      expect(plan.includes.length).toBeGreaterThan(0);
    }
  });
});

describe('estimatePrice — Entreprise (5 € per collaborator, 149 € minimum, online up to 2 000)', () => {
  it('prices it like the other plans: minimum below break-even, then the per-collaborator rate', () => {
    expect(estimatePrice('entreprise', 10, 'monthly')).toMatchObject({ rawMonthly: 50, minimumApplied: true, baseMonthly: 149 });
    expect(estimatePrice('entreprise', 100, 'monthly')).toMatchObject({ baseMonthly: 500, minimumApplied: false, quoteOnly: false });
  });
  it('annual: 10 months billed for 12, the saving is two months', () => {
    expect(estimatePrice('entreprise', 100, 'annual')).toMatchObject({ chargePerCycle: 5_000, annualSavings: 1_000, annualTotal: 5_000 });
  });
  it('is a quote above its own ceiling of 2 000, while Pro and Essentiel are still sold online there', () => {
    expect(estimatePrice('entreprise', 2_000, 'monthly').quoteOnly).toBe(false);
    expect(estimatePrice('entreprise', 2_001, 'monthly')).toMatchObject({ quoteOnly: true, ceiling: 2_000 });
    expect(estimatePrice('pro', 2_001, 'monthly').quoteOnly).toBe(false);
    expect(PRICING_PLANS.find((p) => p.id === 'entreprise')!.maxSelfServe).toBe(2_000);
  });
  it('costs more than Pro for the same team at every size the page can show', () => {
    for (const n of [1, 10, 25, 50, 100, 250, 500, 1_000, 2_000]) {
      expect(estimatePrice('entreprise', n, 'monthly').baseMonthly).toBeGreaterThan(estimatePrice('pro', n, 'monthly').baseMonthly);
    }
  });
});
