import { decideComparison, kpi } from './comparison';

describe('decideComparison', () => {
  it('compares a whole period with the previous one when simulations were sent then', () => {
    expect(decideComparison({ explicitCampaignSelection: false, previousSent: 12 })).toEqual({ available: true, reason: null });
  });
  it('does not compare with an empty previous period (no "+33 pts" out of nothing)', () => {
    expect(decideComparison({ explicitCampaignSelection: false, previousSent: 0 })).toEqual({ available: false, reason: 'NO_PREVIOUS_DATA' });
  });
  it('does not compare a hand-picked set of campaigns with a whole previous period', () => {
    expect(decideComparison({ explicitCampaignSelection: true, previousSent: 50 })).toEqual({ available: false, reason: 'CAMPAIGN_SELECTION' });
  });
});

describe('kpi', () => {
  it('gives the evolution when comparable, rounded like the rates', () => {
    expect(kpi(0.333, 0.25, { available: true, reason: null })).toEqual({ value: 0.333, previous: 0.25, delta: 0.083 });
    expect(kpi(66, 70, { available: true, reason: null })).toEqual({ value: 66, previous: 70, delta: -4 });
  });
  it('gives no previous value and no evolution otherwise — null, not 0', () => {
    expect(kpi(0.333, 0, { available: false, reason: 'NO_PREVIOUS_DATA' })).toEqual({ value: 0.333, previous: null, delta: null });
  });
});
