import { isAutoSyncInterval, nextAutoSyncAt, planDepartures, statusAfterSync } from './microsoft-sync-rules';

describe('statusAfterSync', () => {
  it('deactivates a person whose account was just disabled in the directory', () => {
    expect(statusAfterSync(true, false)).toBe('INACTIVE');
  });
  it('reactivates a person whose account was enabled again', () => {
    expect(statusAfterSync(false, true)).toBe('ACTIVE');
  });
  it('leaves Humely\'s choice alone while the directory state does not change (an admin-deactivated person stays inactive)', () => {
    expect(statusAfterSync(true, true)).toBeNull();
    expect(statusAfterSync(false, false)).toBeNull();
  });
  it('with no known previous state, only applies the safe direction', () => {
    expect(statusAfterSync(null, false)).toBe('INACTIVE');
    expect(statusAfterSync(null, true)).toBeNull();
  });
});

describe('planDepartures', () => {
  it('deactivates the few people the directory no longer returns', () => {
    expect(planDepartures(100, ['a', 'b', 'b'])).toEqual({ deactivate: ['a', 'b'], held: 0 });
  });
  it('holds back a mass disappearance (wrong tenant, lost permission) and touches nobody', () => {
    expect(planDepartures(100, Array.from({ length: 30 }, (_, i) => `p${i}`))).toEqual({ deactivate: [], held: 30 });
  });
  it('holds back when the whole directory vanished', () => {
    expect(planDepartures(4, ['a', 'b', 'c', 'd'])).toEqual({ deactivate: [], held: 4 });
  });
  it('a small organisation losing a couple of people is a normal departure', () => {
    expect(planDepartures(5, ['a', 'b'])).toEqual({ deactivate: ['a', 'b'], held: 0 });
    expect(planDepartures(1, ['a'])).toEqual({ deactivate: ['a'], held: 0 });
  });
  it('nothing missing, nothing to do', () => {
    expect(planDepartures(10, [])).toEqual({ deactivate: [], held: 0 });
  });
});

describe('nextAutoSyncAt', () => {
  const now = new Date('2026-10-20T12:00:00Z');
  it('is now when never synced', () => {
    expect(nextAutoSyncAt({ autoSyncEnabled: true, autoSyncIntervalHours: 6, lastSyncAt: null }, now)).toEqual(now);
  });
  it('is one interval after the last sync', () => {
    expect(nextAutoSyncAt({ autoSyncEnabled: true, autoSyncIntervalHours: 6, lastSyncAt: new Date('2026-10-20T09:00:00Z') }, now)?.toISOString()).toBe('2026-10-20T15:00:00.000Z');
  });
  it('is null when switched off', () => {
    expect(nextAutoSyncAt({ autoSyncEnabled: false, autoSyncIntervalHours: 6, lastSyncAt: null }, now)).toBeNull();
  });
  it('accepts only the offered cadences', () => {
    expect([1, 6, 24].every(isAutoSyncInterval)).toBe(true);
    expect([0, 2, '6', null].some(isAutoSyncInterval)).toBe(false);
  });
});
