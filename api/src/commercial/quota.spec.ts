import { checkQuota, limitsToWindows, quotaMessage, quotaUpgradeHint, windowEnd, windowStart } from './quota';
import { AI_MONTHLY_REQUESTS, PLAN_ENTITLEMENTS, TRIAL_ENTITLEMENTS } from './catalog';

describe('commercial/quota', () => {
  const now = new Date('2026-11-07T23:59:59Z');
  it('computes UTC day and month windows', () => {
    expect(windowStart('DAY', now)).toBe('2026-11-07');
    expect(windowStart('MONTH', now)).toBe('2026-11-01');
    expect(windowEnd('DAY', now).toISOString()).toBe('2026-11-08T00:00:00.000Z');
    expect(windowEnd('MONTH', now).toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(windowEnd('MONTH', new Date('2026-12-31T12:00:00Z')).toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });
  it('accepts a use that fits and refuses the one that does not, at the boundary', () => {
    expect(checkQuota(limitsToWindows({ DAY: 10, MONTH: null }, { DAY: 9, MONTH: 50 }), 1, now)).toEqual({ ok: true });
    const refused = checkQuota(limitsToWindows({ DAY: 10, MONTH: null }, { DAY: 10, MONTH: 50 }), 1, now);
    expect(refused).toMatchObject({ ok: false, period: 'DAY', limit: 10, used: 10 });
  });
  it('null means unlimited', () => expect(checkQuota(limitsToWindows({ DAY: null, MONTH: null }, { DAY: 9999, MONTH: 99999 }), 5, now)).toEqual({ ok: true }));
  it('checks the day before the month', () => {
    const v = checkQuota(limitsToWindows({ DAY: 5, MONTH: 100 }, { DAY: 5, MONTH: 100 }), 1, now);
    expect(v).toMatchObject({ ok: false, period: 'DAY' });
  });
  it('says plainly when it resets', () => {
    const v = checkQuota(limitsToWindows({ DAY: null, MONTH: 100 }, { DAY: 0, MONTH: 100 }), 1, now);
    if (v.ok) throw new Error('expected a refusal');
    expect(quotaMessage('ai.requests', v)).toContain('1 décembre');
  });
  it('proposes the next offer when the MONTHLY quota is used up, never for the daily safeguard', () => {
    const month = checkQuota(limitsToWindows({ DAY: null, MONTH: 50 }, { DAY: 0, MONTH: 50 }), 1, now);
    if (month.ok) throw new Error('expected a refusal');
    expect(quotaMessage('ai.requests', month, 'essentiel')).toContain(`Pro en inclut ${AI_MONTHLY_REQUESTS.pro}`);
    expect(quotaMessage('ai.requests', month, 'pro')).toContain('Entreprise en inclut');
    expect(quotaMessage('ai.requests', month, 'entreprise')).toContain('contactez-nous');
    expect(quotaMessage('ai.requests', month, null)).not.toContain('Pro en inclut');
    expect(quotaUpgradeHint('essentiel', 'DAY')).toBeNull();
  });
  it('the plans carry the decided monthly AI quotas (provisional): Essentiel 50, Pro 300, Entreprise 1 000, the trial bounded like Pro', () => {
    expect(PLAN_ENTITLEMENTS.essentiel.quotas['ai.requests'].MONTH).toBe(50);
    expect(PLAN_ENTITLEMENTS.pro.quotas['ai.requests'].MONTH).toBe(300);
    expect(PLAN_ENTITLEMENTS.entreprise.quotas['ai.requests'].MONTH).toBe(1_000);
    expect(TRIAL_ENTITLEMENTS.quotas['ai.requests'].MONTH).toBe(300);
  });
});
