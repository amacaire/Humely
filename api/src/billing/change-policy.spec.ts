import { changeTiming, planChangeTiming } from './change-policy';

const monthly = (baseMonthlyCents: number) => ({ baseMonthlyCents, billing: 'monthly' as const });
const annual = (baseMonthlyCents: number) => ({ baseMonthlyCents, billing: 'annual' as const });

describe('billing/change-policy', () => {
  it('an increase takes effect now (charged pro rata, shown before confirming)', () => {
    expect(changeTiming(monthly(10_000), monthly(12_000))).toBe('IMMEDIATE');
  });
  it('a decrease — fewer collaborators or a lower plan — waits for the renewal', () => {
    expect(changeTiming(monthly(10_000), monthly(8_000))).toBe('AT_RENEWAL');
    expect(changeTiming(annual(40_000), annual(20_000))).toBe('AT_RENEWAL');
  });
  it('an unchanged price is immediate (nothing to wait for)', () => {
    expect(changeTiming(monthly(10_000), monthly(10_000))).toBe('IMMEDIATE');
  });
  it('monthly → annual is immediate; annual → monthly waits for the renewal even at the same base price', () => {
    expect(changeTiming(monthly(10_000), annual(10_000))).toBe('IMMEDIATE');
    expect(changeTiming(annual(10_000), monthly(10_000))).toBe('AT_RENEWAL');
    expect(changeTiming(annual(10_000), monthly(15_000))).toBe('AT_RENEWAL');
  });
  it('an unknown current price is immediate', () => {
    expect(changeTiming(null, monthly(5_000))).toBe('IMMEDIATE');
  });
});

describe('billing/change-policy — changing plan', () => {
  const at = (plan: 'essentiel' | 'pro' | 'entreprise', base: number, billing: 'monthly' | 'annual' = 'monthly') => ({ plan, baseMonthlyCents: base, billing });
  it('same plan: exactly the rules of changeTiming', () => {
    expect(planChangeTiming(at('pro', 10_000), at('pro', 12_000))).toBe('IMMEDIATE');
    expect(planChangeTiming(at('pro', 10_000), at('pro', 8_000))).toBe('AT_RENEWAL');
    expect(planChangeTiming(at('pro', 10_000, 'annual'), at('pro', 10_000))).toBe('AT_RENEWAL');
  });
  it('a higher plan opens now (Pro → Entreprise at the same headcount costs more, so it is immediate and pro rata)', () => {
    expect(planChangeTiming(at('pro', 20_000), at('entreprise', 25_000))).toBe('IMMEDIATE');
    expect(planChangeTiming(at('essentiel', 10_000), at('pro', 20_000))).toBe('IMMEDIATE');
  });
  it('a lower plan waits for the renewal, so the rights paid for stay until then', () => {
    expect(planChangeTiming(at('entreprise', 25_000), at('pro', 20_000))).toBe('AT_RENEWAL');
  });
  it('refuses to mix: a higher plan that also lowers the bill, or a lower plan that also raises it', () => {
    expect(planChangeTiming(at('pro', 99_000), at('entreprise', 30_000))).toBe('MIXED'); // fewer collaborators
    expect(planChangeTiming(at('pro', 20_000, 'annual'), at('entreprise', 25_000, 'monthly'))).toBe('MIXED'); // annual → monthly
    expect(planChangeTiming(at('entreprise', 25_000), at('pro', 40_000))).toBe('MIXED'); // more collaborators on a lower plan
  });
  it('an unknown current price stays immediate', () => {
    expect(planChangeTiming(null, at('entreprise', 25_000))).toBe('IMMEDIATE');
  });
});
