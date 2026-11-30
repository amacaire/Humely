import { describe, expect, it } from 'vitest';
import type { ImpactWindow, Overview, TeamRow } from './gamification-types';
import { challengeCompletion, challengePreview, comparisonText, engagementSuggestions, impactCaveats, impactMetrics, indicatorsOf, ladderOf, proportionMove, sortTeams, teamLevers, windowText } from './league-pilotage';

type On = Extract<Overview, { enabled: true }>;
const overview = (over: Partial<On> = {}): On => ({
  enabled: true, settings: { leaderboardIndividual: true, leaderboardTeams: true, recognition: true } as never, period: 'month', window: { from: '2026-10-31T23:00:00Z', to: '2026-11-28T12:00:00Z' },
  comparison: { from: '2026-09-30T22:00:00Z', to: '2026-10-28T12:00:00Z', elapsedDays: 28, participation: { value: 10, participants: 8, population: 80 }, reportRate: { value: 10, reports: 10, exposed: 100 }, trainingCompletion: { value: 40, completed: 20, assigned: 50 }, xp: { total: 400, growthPercent: 25 } },
  kpis: { participation: { value: 25, participants: 20, population: 80 }, reportRate: { value: 20, reports: 20, exposed: 100 }, trainingCompletion: { value: 60, completed: 30, assigned: 50 }, xp: { total: 500, previousTotal: 800, growthPercent: -37 } },
  levelDistribution: null, badgesUnlocked: [], ...over,
}) as On;

describe('proportionMove', () => {
  it('calls a gap better only when the two intervals do not overlap', () => {
    expect(proportionMove({ count: 40, base: 100 }, { count: 10, base: 100 })).toMatchObject({ points: 30, direction: 'up', verdict: 'better', significant: true });
    expect(proportionMove({ count: 12, base: 100 }, { count: 10, base: 100 })).toMatchObject({ points: 2, significant: false, verdict: 'neutral' });
    expect(proportionMove({ count: 5, base: 100 }, { count: 30, base: 100 })).toMatchObject({ direction: 'down', verdict: 'worse' });
  });
  it('has no move without a base on either side', () => {
    expect(proportionMove({ count: 0, base: 0 }, { count: 1, base: 10 })).toBeNull();
  });
});

describe('indicatorsOf', () => {
  it('puts the four engagement indicators in the order of the questions, each with its denominator in words', () => {
    const list = indicatorsOf(overview());
    expect(list.map((i) => i.key)).toEqual(['participation', 'training', 'reports', 'xp']);
    expect(list[0].context).toBe('20 collaborateurs sur 80 ont réalisé au moins une action valorisée (signalement, cours ou quiz) sur la période.');
    expect(list[1].context).toContain('30 sur 50 formations assignées');
  });

  it('judges every move by the aligned previous period, and calls it only when it is readable', () => {
    const [participation, training, reports, xp] = indicatorsOf(overview());
    // 25 % against 10 % on 80 people: a visible gap, but still within the noise of such small groups.
    expect(participation.move).toMatchObject({ points: 15, verdict: 'neutral', significant: false });
    expect(training.move?.points).toBe(20);
    expect(reports.move).toMatchObject({ points: 10 });
    // XP uses the server's aligned growth (+25 %), not the whole-period figure (−37 %).
    expect(xp.move).toMatchObject({ points: 25, unit: '%', verdict: 'better' });
    // The same gap on a large organisation is a real improvement.
    const large = indicatorsOf(overview({ kpis: { ...overview().kpis, participation: { value: 25, participants: 250, population: 1000 } }, comparison: { ...overview().comparison!, participation: { value: 10, participants: 100, population: 1000 } } }));
    expect(large[0].move).toMatchObject({ points: 15, verdict: 'better', significant: true });
  });

  it('says why there is no move since the launch, or when the previous base is empty', () => {
    const since = indicatorsOf(overview({ period: 'all-time', comparison: null }));
    expect(since.every((i) => i.move === null)).toBe(true);
    expect(since[0].moveMissing).toContain('lancement');
    const empty = indicatorsOf(overview({ kpis: { ...overview().kpis, trainingCompletion: { value: null, completed: 0, assigned: 0 } } }));
    expect(empty[1].move).toBeNull();
    expect(empty[1].context).toBe('Aucune formation assignée sur la période.');
  });

  it('never invents an XP percentage on a base too small', () => {
    const xp = indicatorsOf(overview({ comparison: { ...overview().comparison!, xp: { total: 3, growthPercent: null } } }))[3];
    expect(xp.move).toBeNull();
    expect(xp.moveMissing).toContain('Trop peu');
  });
});

describe('period texts', () => {
  it('names what the figures cover and what they are compared with', () => {
    expect(windowText(overview())).toMatch(/^Du .* à aujourd’hui$/);
    expect(windowText(overview({ period: 'all-time', window: { from: null, to: 'x' } }))).toBe('Depuis le lancement de la Cyber League');
    expect(comparisonText(overview())).toContain('même moment de la période précédente');
    expect(comparisonText(overview({ period: 'all-time', comparison: null }))).toContain('Pas de comparaison');
  });
});

describe('ladderOf', () => {
  it('gives counts, shares, the most frequent step and who has gone beyond the first', () => {
    const l = ladderOf([{ level: 1, name: 'Initié', count: 6 }, { level: 2, name: 'Vigilant', count: 3 }, { level: 3, name: 'Détecteur', count: 1 }]);
    expect(l.total).toBe(10);
    expect(l.steps.map((s) => s.share)).toEqual([60, 30, 10]);
    expect(l.modal?.name).toBe('Initié');
    expect(l.beyondFirst).toBe(40);
  });
  it('is empty without profiles', () => {
    expect(ladderOf([{ level: 1, name: 'Initié', count: 0 }])).toMatchObject({ total: 0, modal: null, beyondFirst: 0 });
  });
});

describe('impactMetrics', () => {
  const w = (over: Partial<ImpactWindow>): ImpactWindow => ({ from: 'a', to: 'b', sent: 100, reported: 10, reportRate: 10, medianReportMinutes: 60, clickRate: 20, meanDifficulty: 2, realReports: 1, ...over });
  it('reads each figure by its nature: more reports is good, more clicks or a longer delay is not', () => {
    const m = impactMetrics(w({}), w({ reportRate: 18, clickRate: 24, medianReportMinutes: 30, realReports: 4 }), { reportRate: 8, clickRate: 4, medianReportMinutes: -30, realReports: 3 });
    expect(m.map((x) => [x.key, x.verdict])).toEqual([['reportRate', 'better'], ['delay', 'better'], ['clickRate', 'worse'], ['real', 'better']]);
  });
  it('stays neutral when nothing moved or a figure is missing', () => {
    const m = impactMetrics(w({}), w({}), { reportRate: 0, clickRate: null, medianReportMinutes: null, realReports: 0 });
    expect(m.every((x) => x.verdict === 'neutral')).toBe(true);
  });
  it('always carries the non-causality caveat, and the data ones when they apply', () => {
    expect(impactCaveats({ status: 'READY', provisional: false, comparableDifficulty: true })).toEqual(['not-causal']);
    expect(impactCaveats({ status: 'INSUFFICIENT_DATA', provisional: true, comparableDifficulty: false })).toEqual(['insufficient', 'provisional', 'difficulty', 'not-causal']);
  });
});

describe('teams', () => {
  const team = (name: string, over: Partial<TeamRow> = {}): TeamRow => ({ rank: 1, name, members: 8, participation: 30, reportRate: 20, completion: 50, score: 50, ...over });
  it('sorts by the chosen figure without ever attaching a rank, missing figures last', () => {
    const rows = [team('B', { score: 40, reportRate: null }), team('A', { score: 80, reportRate: 10 }), team('C', { score: 60, reportRate: 30 })];
    expect(sortTeams(rows, 'score').map((t) => t.name)).toEqual(['A', 'C', 'B']);
    expect(sortTeams(rows, 'reports').map((t) => t.name)).toEqual(['C', 'A', 'B']);
    expect(sortTeams(rows, 'name').map((t) => t.name)).toEqual(['A', 'B', 'C']);
  });
  it('names a strongest and an open lever, constructively, and nothing when the team is even or has one figure', () => {
    expect(teamLevers(team('A', { participation: 60, reportRate: 40, completion: 20 }))).toEqual({ strongest: 'participation', open: 'training' });
    expect(teamLevers(team('A', { participation: 30, reportRate: 30, completion: 30 }))).toBeNull();
    expect(teamLevers(team('A', { reportRate: null, completion: null }))).toBeNull();
  });
});

describe('challenges', () => {
  it('measures completion among those who started, not among everyone', () => {
    expect(challengeCompletion({ started: 8, completed: 2 })).toBe(25);
    expect(challengeCompletion({ started: 0, completed: 0 })).toBeNull();
    expect(challengeCompletion({ started: 2, completed: 5 })).toBe(100);
  });
  it('previews the exact sentence the server will give the challenge', () => {
    expect(challengePreview('Ventes', 'REPORT_RATE', 80, true)).toBe('Ventes : 80 % de signalements ce mois-ci');
    expect(challengePreview('Ventes', 'TRAINING_COMPLETION', 60, false)).toBe('Ventes : 60 % de formations terminées sur le mois');
    expect(challengePreview(null, 'PARTICIPATION', 50, true)).toBeNull();
  });
});

describe('engagementSuggestions', () => {
  const base = { goalPercent: 50, individualRanking: true, hasTeamChallenge: true, eligibleTeams: 0, recapSentOnce: true };
  it('suggests a reminder when participation is under the collective goal, with the figures that trigger it', () => {
    const s = engagementSuggestions({ ...base, overview: overview({ kpis: { ...overview().kpis, participation: { value: 25, participants: 20, population: 80 } } }) });
    expect(s[0]).toMatchObject({ id: 'recap' });
    expect(s[0].why).toContain('20 collaborateurs sur 80 (25 %)');
  });
  it('suggests nothing when everything is on track', () => {
    const o = overview({ kpis: { ...overview().kpis, participation: { value: 60, participants: 48, population: 80 } } });
    expect(engagementSuggestions({ ...base, overview: o })).toEqual([]);
  });
  it('proposes a team challenge only when a team is eligible and none runs', () => {
    const o = overview({ kpis: { ...overview().kpis, participation: { value: 60, participants: 48, population: 80 } } });
    expect(engagementSuggestions({ ...base, overview: o, hasTeamChallenge: false, eligibleTeams: 2 })[0].id).toBe('team-challenge');
    expect(engagementSuggestions({ ...base, overview: o, hasTeamChallenge: false, eligibleTeams: 0 })).toEqual([]);
  });
  it('caps the list at three and never repeats one', () => {
    const o = overview({ settings: { leaderboardIndividual: false, leaderboardTeams: true, recognition: true } as never, kpis: { ...overview().kpis, trainingCompletion: { value: 10, completed: 1, assigned: 10 } } });
    const s = engagementSuggestions({ ...base, overview: o, hasTeamChallenge: false, eligibleTeams: 1, recapSentOnce: false });
    expect(s.length).toBeLessThanOrEqual(3);
    expect(new Set(s.map((x) => x.id)).size).toBe(s.length);
  });
});
