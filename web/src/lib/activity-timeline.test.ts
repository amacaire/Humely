import { describe, expect, it } from 'vitest';
import { activityCategory, groupByDay } from './activity-timeline';

describe('activityCategory', () => {
  it('files an action under the family its icon should speak of', () => {
    expect(activityCategory('MFA_POLICY_CHANGED')).toBe('security');
    expect(activityCategory('MEMBER_INVITED')).toBe('access');
    expect(activityCategory('SMTP_CONFIG_UPDATED')).toBe('integrations');
    expect(activityCategory('GOOGLE_CONNECTION_CREATED')).toBe('integrations');
    expect(activityCategory('BILLING_SUBSCRIPTION_CHANGED')).toBe('billing');
    expect(activityCategory('GROUP_CREATED')).toBe('people');
    expect(activityCategory('CAMPAIGN_LAUNCHED')).toBe('simulation');
    expect(activityCategory('TRAINING_ASSIGNED')).toBe('training');
    expect(activityCategory('AI_ASSISTANT_SETTINGS_CHANGED')).toBe('modules');
    expect(activityCategory('GAMIFICATION_SETTINGS_CHANGED')).toBe('modules');
  });
  it('treats whatever reads or leaves the organisation as data, wherever it comes from', () => {
    for (const action of ['RISK_REPORT_EXPORTED', 'RISK_INDIVIDUAL_LIST_VIEWED', 'PRIVACY_SETTINGS_CHANGED', 'EMPLOYEE_DATA_ERASED', 'ORGANIZATION_EXPORTED', 'EXPOSURE_MONITORING_ENABLED']) expect(activityCategory(action), action).toBe('data');
  });
  it('falls back to the generic settings family for an unknown code', () => {
    expect(activityCategory('SETTINGS_CHANGED')).toBe('settings');
    expect(activityCategory('SOMETHING_NEW')).toBe('settings');
  });
});

describe('groupByDay', () => {
  const now = new Date(2026, 10, 29, 16, 30);
  const at = (day: number, hour: number, month = 10, year = 2026) => ({ createdAt: new Date(year, month, day, hour, 5).toISOString(), id: `${year}-${month}-${day}-${hour}` });
  it('names today and yesterday, writes out older days, and keeps the order', () => {
    const groups = groupByDay([at(29, 15), at(29, 9), at(28, 22), at(21, 10)], now, 'fr');
    expect(groups.map((g) => g.items.length)).toEqual([2, 1, 1]);
    expect(groups[0].label).toBe('Aujourd’hui');
    expect(groups[1].label).toBe('Hier');
    expect(groups[2].label).toBe('21 novembre');
    expect(groups[0].items.map((e) => e.id)).toEqual(['2026-10-29-15', '2026-10-29-9']);
  });
  it('adds the year only when it is not the current one', () => {
    expect(groupByDay([at(3, 10, 5, 2025)], now, 'fr')[0].label).toBe('3 juin 2025');
  });
  it('gives no group for no events', () => expect(groupByDay([], now)).toEqual([]));
});
