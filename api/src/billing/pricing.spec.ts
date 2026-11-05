import { chargeAmountCents, planById } from './pricing';

describe('billing/pricing — server-side authoritative price', () => {
  it('applies the per-employee rate above the minimum, monthly', () => {
    expect(chargeAmountCents('essentiel', 50, 'monthly')).toBe(50 * 2 * 100); // 100€ -> 10 000 cents
    expect(chargeAmountCents('pro', 50, 'monthly')).toBe(50 * 4 * 100);
    expect(chargeAmountCents('academie', 50, 'monthly')).toBe(50 * 1 * 100);
  });

  it('applies the monthly minimum below the break-even headcount', () => {
    expect(chargeAmountCents('essentiel', 1, 'monthly')).toBe(39 * 100); // 1 * 2€ = 2€ < 39€ minimum
    expect(chargeAmountCents('pro', 1, 'monthly')).toBe(79 * 100);
    expect(chargeAmountCents('academie', 1, 'monthly')).toBe(19 * 100);
  });

  it('prices the standalone Académie plan below Essentiel — a single module, never the full bundle', () => {
    expect(chargeAmountCents('academie', 50, 'monthly')).toBeLessThan(chargeAmountCents('essentiel', 50, 'monthly'));
  });

  it('charges BILLED_MONTHS_ANNUAL (10) times the monthly base in one annual charge', () => {
    expect(chargeAmountCents('essentiel', 50, 'annual')).toBe(50 * 2 * 10 * 100);
    expect(chargeAmountCents('essentiel', 1, 'annual')).toBe(39 * 10 * 100);
  });

  it('clamps a hostile or malformed employee count instead of producing a bogus charge', () => {
    expect(chargeAmountCents('essentiel', -5, 'monthly')).toBe(39 * 100); // clamps to MIN_EMPLOYEES=1 -> minimum applies
    expect(chargeAmountCents('essentiel', 0, 'monthly')).toBe(39 * 100);
    expect(chargeAmountCents('essentiel', NaN, 'monthly')).toBe(39 * 100);
    expect(chargeAmountCents('essentiel', 999_999_999, 'monthly')).toBe(10_000 * 2 * 100); // clamps to MAX_EMPLOYEES=10,000
  });

  it('throws on an unknown plan id rather than silently charging something', () => {
    expect(() => chargeAmountCents('enterprise' as never, 50, 'monthly')).toThrow('Offre inconnue');
    expect(() => planById('enterprise' as never)).toThrow('Offre inconnue');
  });
});
