import { changeTiming } from './change-policy';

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
