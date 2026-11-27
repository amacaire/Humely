import { recapActions, renderLeagueRecapEmail, recapHeadline, type LeagueRecapData } from '../league-recap-email';
import { realReportMessageKey, verdictEffect } from '../../report-button/real-report-verdict';
import {
  DEFAULT_GAMIFICATION_SETTINGS, GAMIFICATION_V1, IMPACT_V1, capAvoidedAgainstJournal, capWeeklyAgainstJournal, complianceChecklist, computeLeagueImpact, cseNotice, deriveAwards,
  employeeNotice, noticeToText, evaluateChallenge, evaluateTeamChallenge, median, sanitizeComplianceRecord, scoreSeason, scoringRules, teamChallengeTitle,
  type ImpactExposure, type RealReportFact, type TeamInput, type XpAward,
} from './index';

const DAY = 86_400_000;
const at = (iso: string) => new Date(iso);

describe('Real phishing reported and confirmed', () => {
  const real = (id: string, iso: string, messageKey: string | null = null): RealReportFact => ({ id, qualifiedAt: at(iso), messageKey });

  it('rewards a confirmed report on the day it was confirmed', () => {
    const awards = deriveAwards({ exposures: [], trainings: [], realReports: [real('r1', '2026-03-04T10:00:00Z')] });
    expect(awards).toEqual([expect.objectContaining({ eventType: 'REAL_PHISHING_REPORTED', sourceType: 'REAL_REPORT', sourceId: 'r1', xp: GAMIFICATION_V1.xp.realReport, occurredAt: at('2026-03-04T10:00:00Z') })]);
  });

  it('is capped per ISO week, earliest confirmations first', () => {
    const awards = deriveAwards({ exposures: [], trainings: [], realReports: [real('a', '2026-03-03T09:00:00Z'), real('b', '2026-03-04T09:00:00Z'), real('c', '2026-03-05T09:00:00Z'), real('d', '2026-03-10T09:00:00Z')] });
    expect(awards.map((a) => a.sourceId)).toEqual(['a', 'b', 'd']);
    expect(GAMIFICATION_V1.caps.realReportsPerWeek).toBe(2);
  });

  it('counts the same message once per person', () => {
    const awards = deriveAwards({ exposures: [], trainings: [], realReports: [real('a', '2026-03-03T09:00:00Z', 'id:<x@y>'), real('b', '2026-03-12T09:00:00Z', 'id:<x@y>')] });
    expect(awards.map((a) => a.sourceId)).toEqual(['a']);
  });

  it('keeps the weekly cap against the journal, whatever the order of qualification', () => {
    const candidate = (id: string, iso: string): XpAward => ({ eventType: 'REAL_PHISHING_REPORTED', sourceType: 'REAL_REPORT', sourceId: id, xp: 30, occurredAt: at(iso), metadata: {} });
    const journal = [{ eventType: 'REAL_PHISHING_REPORTED', sourceId: 'a', occurredAt: at('2026-03-03T09:00:00Z') }, { eventType: 'REAL_PHISHING_REPORTED', sourceId: 'b', occurredAt: at('2026-03-04T09:00:00Z') }];
    const kept = capWeeklyAgainstJournal([candidate('a', '2026-03-03T09:00:00Z'), candidate('c', '2026-03-05T09:00:00Z'), candidate('d', '2026-03-10T09:00:00Z')], journal);
    expect(kept.map((a) => a.sourceId)).toEqual(['a', 'd']);
  });

  it('leaves the "simulation sans clic" ceiling unchanged (capAvoidedAgainstJournal delegates to the generic one)', () => {
    const avoided = (id: string, iso: string): XpAward => ({ eventType: 'SIMULATION_AVOIDED', sourceType: 'RECIPIENT', sourceId: id, xp: 5, occurredAt: at(iso), metadata: {} });
    const journal = ['x', 'y', 'z'].map((sourceId, i) => ({ sourceId, occurredAt: at(`2026-03-0${3 + i}T09:00:00Z`) }));
    expect(capAvoidedAgainstJournal([avoided('w', '2026-03-06T09:00:00Z'), avoided('v', '2026-03-10T09:00:00Z')], journal).map((a) => a.sourceId)).toEqual(['v']);
  });

  it('counts in the season like a reflex, under the weekly quota', () => {
    const events = [1, 2, 3, 4].map((n) => ({ eventType: 'REAL_PHISHING_REPORTED', xp: 30, at: at(`2026-03-0${2 + n}T09:00:00Z`), sourceId: `r${n}` }));
    const score = scoreSeason(events, '2026-03');
    expect(score.families).toEqual(['REFLEX']);
    expect(score.base).toBe(30 * 3 + 15);
  });

  it('counts as a positive action for the weekly challenge, and the rules explain it', () => {
    const now = at('2026-03-05T12:00:00Z');
    const state = evaluateChallenge({ kind: 'WEEKLY', objective: { metric: 'positiveActions', target: 1 } }, { exposures: [], trainings: [], realReports: [real('r', '2026-03-04T09:00:00Z')] }, { now });
    expect(state.complete).toBe(true);
    expect(scoringRules().some((r) => r.label === 'Vrai phishing signalé' && /équipe sécurité/.test(r.note ?? ''))).toBe(true);
  });

  it('identifies a message by Message-ID, else by sender and subject', () => {
    expect(realReportMessageKey({ messageId: ' <ABC@x> ', senderEmail: 'a@b.c', subject: 'S' })).toBe('id:<abc@x>');
    expect(realReportMessageKey({ messageId: null, senderEmail: 'A@B.C', subject: '  Facture   urgente ' })).toBe('from:a@b.c|facture urgente');
    expect(realReportMessageKey({ messageId: null, senderEmail: null, subject: 'S' })).toBeNull();
  });

  it('only a confirmed verdict awards; moving away from it withdraws; spam and legitimate never cost anything', () => {
    expect(verdictEffect('PENDING', 'CONFIRMED_PHISHING')).toBe('AWARD');
    expect(verdictEffect('CONFIRMED_PHISHING', 'SPAM')).toBe('WITHDRAW');
    expect(verdictEffect('PENDING', 'LEGITIMATE')).toBe('NONE');
    expect(verdictEffect('SPAM', 'LEGITIMATE')).toBe('NONE');
    expect(verdictEffect('CONFIRMED_PHISHING', 'CONFIRMED_PHISHING')).toBe('NONE');
  });
});

describe('Impact de la Cyber League', () => {
  const launch = at('2026-04-01T00:00:00Z');
  const exposure = (sent: Date, reportAfterMin: number | null, clickAfterMin: number | null = null, difficulty: ImpactExposure['difficulty'] = 'MEDIUM'): ImpactExposure => ({
    sentAt: sent, reportedAt: reportAfterMin === null ? null : new Date(sent.getTime() + reportAfterMin * 60_000), failedAt: clickAfterMin === null ? null : new Date(sent.getTime() + clickAfterMin * 60_000), difficulty,
  });
  const series = (start: Date, n: number, reported: number, delayMin: number) => Array.from({ length: n }, (_, i) => exposure(new Date(start.getTime() + i * 3600_000), i < reported ? delayMin : null));

  it('needs a launch date', () => {
    expect(computeLeagueImpact({ launchAt: null, now: launch, exposures: [], realReports: [] }).status).toBe('NO_LAUNCH_DATE');
  });

  it('waits for 14 days plus the observation window', () => {
    const r = computeLeagueImpact({ launchAt: launch, now: new Date(launch.getTime() + 10 * DAY), exposures: [], realReports: [] });
    expect(r.status).toBe('TOO_EARLY');
    expect(r.availableOn).toBe(new Date(launch.getTime() + (IMPACT_V1.minWindowDays + IMPACT_V1.observationDays) * DAY).toISOString());
  });

  it('compares two windows of the same length, ending where observation is complete', () => {
    const now = new Date(launch.getTime() + 67 * DAY);
    const before = series(new Date(launch.getTime() - 40 * DAY), 40, 8, 600);
    const after = series(new Date(launch.getTime() + 5 * DAY), 40, 20, 90);
    const r = computeLeagueImpact({ launchAt: launch, now, exposures: [...before, ...after], realReports: [new Date(launch.getTime() - DAY), new Date(launch.getTime() + DAY), new Date(launch.getTime() + 2 * DAY)] });
    expect(r.status).toBe('READY');
    expect(r.windowDays).toBe(60);
    expect(r.provisional).toBe(false);
    expect(r.before!.reportRate).toBe(20);
    expect(r.after!.reportRate).toBe(50);
    expect(r.delta).toEqual({ reportRate: 30, medianReportMinutes: -510, clickRate: 0, realReports: 1 });
    expect(r.comparableDifficulty).toBe(true);
  });

  it('counts a report only within the observation window, on both sides', () => {
    const sent = new Date(launch.getTime() - 20 * DAY);
    const r = computeLeagueImpact({ launchAt: launch, now: new Date(launch.getTime() + 40 * DAY), exposures: [exposure(sent, 8 * 24 * 60), exposure(sent, 60)], realReports: [] });
    expect(r.before!.reported).toBe(1);
    expect(r.status).toBe('INSUFFICIENT_DATA');
  });

  it('says when there is nothing before, and flags a difficulty mismatch', () => {
    const now = new Date(launch.getTime() + 40 * DAY);
    expect(computeLeagueImpact({ launchAt: launch, now, exposures: series(new Date(launch.getTime() + DAY), 30, 3, 30), realReports: [] }).status).toBe('NO_BEFORE_DATA');
    const easy = Array.from({ length: 25 }, (_, i) => exposure(new Date(launch.getTime() - (i + 1) * 3600_000), null, null, 'EASY'));
    const hard = Array.from({ length: 25 }, (_, i) => exposure(new Date(launch.getTime() + (i + 1) * 3600_000), null, null, 'EXPERT'));
    expect(computeLeagueImpact({ launchAt: launch, now, exposures: [...easy, ...hard], realReports: [] }).comparableDifficulty).toBe(false);
  });

  it('median', () => {
    expect(median([])).toBeNull();
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});

describe('Team challenges', () => {
  const team = (over: Partial<TeamInput> = {}): TeamInput => ({ groupId: 'g', name: 'Ventes', members: 8, participants: 4, exposures: 10, reports: 8, trainingsAssigned: 0, trainingsCompleted: 0, ...over });

  it('reads the same ratio as the team ranking', () => {
    expect(evaluateTeamChallenge({ metric: 'REPORT_RATE', target: 80 }, team(), 5, false)).toEqual({ status: 'REACHED', value: 80, target: 80, percent: 100 });
    expect(evaluateTeamChallenge({ metric: 'PARTICIPATION', target: 80 }, team(), 5, false)).toEqual({ status: 'IN_PROGRESS', value: 50, target: 80, percent: 63 });
  });

  it('hides a team under the threshold, and only says "missed" once the month is over', () => {
    expect(evaluateTeamChallenge({ metric: 'REPORT_RATE', target: 80 }, team({ members: 3 }), 5, false).status).toBe('HIDDEN');
    expect(evaluateTeamChallenge({ metric: 'PARTICIPATION', target: 80 }, team(), 5, true).status).toBe('MISSED');
    expect(evaluateTeamChallenge({ metric: 'TRAINING_COMPLETION', target: 50 }, team(), 5, false).status).toBe('NO_DATA');
  });

  it('is phrased like the product promise', () => {
    expect(teamChallengeTitle('Ventes', 'REPORT_RATE', 80, true)).toBe('Ventes : 80 % de signalements ce mois-ci');
  });
});

describe('Conformité France', () => {
  const ctx = (over: Partial<Parameters<typeof complianceChecklist>[0]> = {}) => ({ orgName: 'Acme', settings: { ...DEFAULT_GAMIFICATION_SETTINGS }, minGroupSize: 5, record: {}, ...over });

  it('sanitizes the record', () => {
    expect(sanitizeComplianceRecord({ employeesInformedAt: '2026-03-01', cseInformedAt: 'hier', cseNotApplicable: 'yes', other: 1 })).toEqual({ employeesInformedAt: '2026-03-01' });
    expect(sanitizeComplianceRecord(null)).toEqual({});
  });

  it('lists what remains to the organisation until it declares it done', () => {
    const todo = complianceChecklist(ctx());
    expect(todo.find((i) => i.key === 'EMPLOYEES_INFORMED')!.status).toBe('TODO');
    expect(todo.find((i) => i.key === 'CSE_INFORMED')!.reference).toBe('Art. L2312-38 C. trav.');
    const done = complianceChecklist(ctx({ record: { employeesInformedAt: '2026-03-01', cseNotApplicable: true } }));
    expect(done.find((i) => i.key === 'EMPLOYEES_INFORMED')!.detail).toContain('01/03/2026');
    expect(done.find((i) => i.key === 'CSE_INFORMED')!.status).toBe('INFO');
  });

  it('writes the notices from the settings actually in force', () => {
    const off = JSON.stringify(employeeNotice(ctx()));
    expect(off).toContain('ne voient ni vos points ni vos badges');
    expect(off).toContain('pseudonyme');
    const on = JSON.stringify(employeeNotice(ctx({ settings: { ...DEFAULT_GAMIFICATION_SETTINGS, managerNames: true, displayMode: 'NAMES' }, minGroupSize: 8 })));
    expect(on).toContain('voient le classement avec le nom des participants');
    expect(on).toContain('au moins 8 personnes');
    expect(JSON.stringify(cseNotice(ctx()))).toContain('L2312-38');
  });

  it('never shows a template placeholder on the employee page', () => {
    expect(noticeToText(employeeNotice(ctx()))).toMatch(/\[[^\]]+\]/);
    expect(noticeToText(employeeNotice(ctx(), { forEmployees: true }))).not.toMatch(/\[[^\]]+\]/);
  });
});

describe('Monthly recap e-mail', () => {
  const data = (over: Partial<LeagueRecapData> = {}): LeagueRecapData => ({
    orgName: 'Acme', firstName: 'Camille', seasonLabel: 'mars 2026', nextSeasonLabel: 'avril 2026', score: 128, previousScore: 95,
    actions: [{ label: 'Phishing signalé', count: 2 }], rank: null, onPodium: false, title: false, collective: { percent: 42, target: 50, reached: false }, teamChallenges: [],
    spaceUrl: 'https://api.example.com/api/v1/public/league-recap/t/go', unsubscribeUrl: 'https://app.example.com/recap/t', ...over,
  });

  it('says it positively, even with no points', () => {
    expect(recapHeadline({ score: 0, previousScore: 40, seasonLabel: 'mars 2026', nextSeasonLabel: 'avril 2026' })).toMatch(/repart de zéro/);
    expect(recapHeadline({ score: 128, previousScore: 95, seasonLabel: 'mars 2026', nextSeasonLabel: 'avril 2026' })).toBe('128 points en mars 2026, 33 de plus que le mois précédent.');
  });

  it('carries no image unless the sender chose to measure opens, and then says so', () => {
    const plain = renderLeagueRecapEmail(data());
    expect(plain.html.match(/<img[^>]*src="(?!cid:humely-logo@humely")/gi)).toBeNull(); // only Humely's embedded logo
    expect(plain.html).toContain('Se désabonner');
    expect(plain.text).toContain('https://app.example.com/recap/t');
    const tracked = renderLeagueRecapEmail(data({ pixelUrl: 'https://api.example.com/api/v1/public/league-recap/t/open.gif' }));
    expect(tracked.html).toContain('open.gif');
    expect(tracked.html).toContain('image de mesure d’ouverture');
  });

  it('escapes what comes from the organisation and refuses an unsafe link', () => {
    expect(renderLeagueRecapEmail(data({ orgName: '<b>Acme</b>' })).html).toContain('&lt;b&gt;Acme&lt;/b&gt;');
    expect(() => renderLeagueRecapEmail(data({ spaceUrl: 'javascript:alert(1)' }))).toThrow();
  });

  it('shows the rank only when given (people who take part), privately', () => {
    expect(renderLeagueRecapEmail(data({ rank: { rank: 4, total: 12 } })).text).toContain('4e sur 12 participants (visible par vous seul)');
    expect(renderLeagueRecapEmail(data()).text).not.toContain('participants (visible');
  });

  it('groups the actions of the month, badges excluded', () => {
    expect(recapActions([{ eventType: 'PHISHING_REPORTED' }, { eventType: 'PHISHING_REPORTED' }, { eventType: 'BADGE_UNLOCKED' }, { eventType: 'TRAINING_COMPLETED' }])).toEqual([{ label: 'Phishing signalé', count: 2 }, { label: 'Formation terminée', count: 1 }]);
  });
});
