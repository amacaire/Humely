import { describe, expect, it } from 'vitest';
import type { GamificationSettings } from './gamification-types';
import { leagueVisibility, sensitiveLeagueChanges } from './league-settings';

const base: GamificationSettings = { enabled: true, xp: true, badges: true, challenges: true, streaks: true, leaderboard: true, leaderboardIndividual: false, leaderboardTeams: true, recognition: true, cyberHealth: true, displayMode: 'ANONYMOUS', managerNames: false };
const with_ = (patch: Partial<GamificationSettings>): GamificationSettings => ({ ...base, ...patch });
const text = (list: string[]) => list.join(' | ');

describe('what collaborators see', () => {
  it('is only "Mon Cyber Health" when the league is switched off (it does not depend on the league)', () => {
    const v = leagueVisibility(with_({ enabled: false }));
    expect(v.active).toBe(false);
    expect(v.employees).toHaveLength(1);
    expect(v.employees[0]).toContain('Mon Cyber Health');
    expect(v.managers).toEqual([]);
  });
  it('lists what is on, and nothing that is off', () => {
    const v = leagueVisibility(with_({ badges: false, streaks: false, leaderboardTeams: false, recognition: false, cyberHealth: false }));
    expect(text(v.employees)).toContain('points d’expérience');
    expect(text(v.employees)).not.toContain('badges');
    expect(text(v.employees)).not.toContain('séries');
    expect(text(v.employees)).not.toContain('équipes');
    expect(text(v.employees)).not.toContain('podium');
    expect(text(v.employees)).not.toContain('Cyber Health');
  });
  it('shows no challenge without points, since challenges need them', () => {
    expect(text(leagueVisibility(with_({ xp: false })).employees)).not.toContain('défi');
    expect(text(leagueVisibility(with_({ xp: true })).employees)).toContain('défi');
  });
  it('shows no ranking without points or without the ranking switch', () => {
    for (const patch of [{ xp: false }, { leaderboard: false }]) {
      const t = text(leagueVisibility(with_(patch)).employees);
      expect(t).not.toContain('équipes');
      expect(t).not.toContain('podium');
    }
  });
  it('shows no ranking at all when the plan does not include them, whatever the switches', () => {
    const v = leagueVisibility(with_({ leaderboardIndividual: true }), false);
    expect(text(v.employees)).not.toMatch(/équipes|podium|individuel/);
    expect(text(v.employees)).toContain('points d’expérience');
  });
  it('says how people appear on the podium and in the individual ranking', () => {
    expect(text(leagueVisibility(with_({ displayMode: 'ANONYMOUS' })).employees)).toContain('anonyme');
    expect(text(leagueVisibility(with_({ displayMode: 'INITIALS', leaderboardIndividual: true })).employees)).toContain('initiales');
    expect(text(leagueVisibility(with_({ displayMode: 'NAMES', leaderboardIndividual: true })).employees)).toContain('prénom');
  });
  it('reminds that only those who chose to take part appear', () => {
    expect(text(leagueVisibility(base).employees)).toContain('choisi de participer');
    expect(text(leagueVisibility(with_({ leaderboardTeams: false, recognition: false })).employees)).not.toContain('choisi de participer');
  });
});

describe('what managers see', () => {
  it('is exactly what collaborators see, unless managers see names', () => {
    expect(text(leagueVisibility(base).managers)).toContain('Exactement');
    expect(text(leagueVisibility(with_({ managerNames: true })).managers)).toContain('nom des participants');
  });
});

describe('what is never shown', () => {
  it('says no ranking shows clicks, errors or a risk score', () => {
    expect(text(leagueVisibility(base).never)).toContain('clics');
  });
});

describe('sensitive changes', () => {
  it('is empty for an ordinary change', () => {
    expect(sensitiveLeagueChanges(base, with_({ badges: false, streaks: false }))).toEqual([]);
  });
  it('flags what shows more about people', () => {
    expect(sensitiveLeagueChanges(base, with_({ managerNames: true }))[0]).toContain('managers');
    expect(sensitiveLeagueChanges(base, with_({ leaderboardIndividual: true }))[0]).toContain('individuel');
    expect(sensitiveLeagueChanges(base, with_({ displayMode: 'NAMES' }))[0]).toContain('prénom');
    expect(sensitiveLeagueChanges(with_({ displayMode: 'INITIALS' }), with_({ displayMode: 'NAMES' }))).toHaveLength(1);
  });
  it('does not flag going back to something more private', () => {
    expect(sensitiveLeagueChanges(with_({ managerNames: true, displayMode: 'NAMES', leaderboardIndividual: true }), base)).toEqual([]);
  });
  it('flags switching the whole league off, once', () => {
    expect(sensitiveLeagueChanges(base, with_({ enabled: false }))).toHaveLength(1);
  });
});
