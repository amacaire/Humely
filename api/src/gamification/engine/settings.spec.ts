import { copyLeagueSwitches, leagueSwitchesOf, DEFAULT_GAMIFICATION_SETTINGS, mergeGamificationSettings, type GamificationSettings } from './index';

const off: GamificationSettings = { ...DEFAULT_GAMIFICATION_SETTINGS, enabled: false, leaderboardTeams: false, displayMode: 'NAMES', enabledAt: '2026-01-01T00:00:00.000Z' };

describe('mergeGamificationSettings (audit 2026-12-11)', () => {
  it('a request naming only the display mode leaves everything else as stored — a League switched off stays off', () => {
    const next = mergeGamificationSettings(off, { displayMode: 'INITIALS' });
    expect(next).toEqual({ ...off, displayMode: 'INITIALS' });
    expect(next.enabled).toBe(false);
  });

  it('a value of the wrong type, an unknown key or an unknown mode changes nothing', () => {
    expect(mergeGamificationSettings(off, { enabled: 'yes', xp: 1, displayMode: 'EVERYTHING', leagueIncluded: true, hacker: true })).toEqual(off);
  });

  it('enabledAt is never taken from the request', () => {
    expect(mergeGamificationSettings(off, { enabledAt: '2000-01-01' }).enabledAt).toBe(off.enabledAt);
  });

  it('a full form behaves as before', () => {
    const form = { ...DEFAULT_GAMIFICATION_SETTINGS, enabled: true, managerNames: true, displayMode: 'ANONYMOUS' as const };
    const { enabledAt: _ignored, ...merged } = mergeGamificationSettings(off, form);
    void _ignored;
    expect(merged).toEqual(form);
  });

  it('a body that is not an object changes nothing', () => {
    expect(mergeGamificationSettings(off, null)).toEqual(off);
    expect(mergeGamificationSettings(off, [true])).toEqual(off);
  });
});

describe('copyLeagueSwitches — a model\'s League carried to another organisation', () => {
  const now = new Date('2026-12-11T10:00:00Z');
  it('never takes the model\'s activation date', () => {
    expect(copyLeagueSwitches({ enabled: true, enabledAt: '2024-01-01T00:00:00.000Z' }, undefined, now).enabledAt).toBe(now.toISOString());
  });
  it('keeps the target\'s own date while its League stays on, keeps it as history when switched off', () => {
    expect(copyLeagueSwitches({ enabled: true }, { enabled: true, enabledAt: '2025-06-01T00:00:00.000Z' }, now).enabledAt).toBe('2025-06-01T00:00:00.000Z');
    expect(copyLeagueSwitches({ enabled: false }, { enabled: true, enabledAt: '2025-06-01T00:00:00.000Z' }, now)).toMatchObject({ enabled: false, enabledAt: '2025-06-01T00:00:00.000Z' });
    expect(copyLeagueSwitches({ enabled: false }, undefined, now).enabledAt).toBeUndefined();
  });
  it('compares by switches only', () => {
    expect(leagueSwitchesOf({ enabled: true, enabledAt: '2024-01-01T00:00:00.000Z' })).toEqual(leagueSwitchesOf({}));
  });
});
