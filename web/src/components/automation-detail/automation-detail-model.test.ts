import { describe, expect, it } from 'vitest';
import { compareWithPrevious, dateParts, ENGINE, explainDecision, figureOf, finishedCampaigns, moveOf, progressOf, runLine, toneOfChange, type CampaignPoint, type RunLike } from './automation-detail-model';

const camp = (over: Partial<CampaignPoint> & { sent?: number; click?: number; report?: number } = {}): CampaignPoint => ({
  campaignId: over.campaignId ?? 'c', name: 'n', status: over.status ?? 'COMPLETED', startedAt: null, completedAt: over.completedAt ?? '2026-10-01T10:00:00Z',
  scenario: over.scenario ?? { name: 'Colis', category: 'Livraison', difficulty: 'EASY' },
  kpis: { sent: over.sent ?? 14, clickRate: over.click ?? 0.21, reportRate: over.report ?? 0.29 },
});

describe('figureOf — what a figure can honestly be', () => {
  it('says "none" without a campaign', () => expect(figureOf(undefined, 'click')).toEqual({ state: 'none' }));
  it('says "unmeasured" when nobody received the e-mail, never 0 %', () => expect(figureOf(camp({ sent: 0, click: 0 }), 'click')).toEqual({ state: 'unmeasured' }));
  it('keeps a real 0 % as a measure', () => expect(figureOf(camp({ sent: 14, click: 0 }), 'click')).toMatchObject({ state: 'value', rate: 0, small: false }));
  it('flags a small sample but still shows it', () => expect(figureOf(camp({ sent: 2, click: 0.5 }), 'click')).toMatchObject({ state: 'value', small: true, sent: 2 }));
  it('counts people from the unique counts when the API gives them', () => {
    const c = camp({ sent: 14, click: 0.21 }); c.kpis.clickedUnique = 3;
    expect(figureOf(c, 'click')).toMatchObject({ people: 3 });
  });
});

describe('compareWithPrevious — no comparison without enough people on both sides', () => {
  it('is "first" for a single campaign', () => expect(compareWithPrevious(camp(), undefined, 'click')).toEqual({ kind: 'first' }));
  it('refuses to compare when either campaign is small', () => {
    expect(compareWithPrevious(camp({ sent: 2 }), camp(), 'click')).toEqual({ kind: 'too-small' });
    expect(compareWithPrevious(camp(), camp({ sent: 9 }), 'click')).toEqual({ kind: 'too-small' });
  });
  it('does not compare an unmeasured campaign', () => expect(compareWithPrevious(camp(), camp({ sent: 0 }), 'click')).toEqual({ kind: 'too-small' }));
  it('computes points from the rounded figures shown', () => {
    expect(compareWithPrevious(camp({ click: 0.214 }), camp({ click: 0.286 }), 'click')).toEqual({ kind: 'down', points: 8, previousRate: 0.286 });
    expect(compareWithPrevious(camp({ report: 0.5 }), camp({ report: 0.36 }), 'report')).toMatchObject({ kind: 'up', points: 14 });
  });
  it('says "same" only when the shown figures are equal', () => expect(compareWithPrevious(camp({ click: 0.21 }), camp({ click: 0.214 }), 'click')).toMatchObject({ kind: 'same' }));
  it('reads a fall in clicks and a rise in reports as good', () => {
    expect(toneOfChange('click', 'down')).toBe('good');
    expect(toneOfChange('click', 'up')).toBe('watch');
    expect(toneOfChange('report', 'up')).toBe('good');
    expect(toneOfChange('report', 'down')).toBe('watch');
  });
});

describe('progressOf — a curve only when there is something to draw', () => {
  const dated = (n: number, sent = 14) => Array.from({ length: n }, (_, i) => camp({ campaignId: `c${i}`, completedAt: `2026-0${i + 1}-01T10:00:00Z`, sent }));
  it('is empty with nothing measured', () => {
    expect(progressOf([]).kind).toBe('empty');
    expect(progressOf(dated(2, 0)).kind).toBe('empty');
  });
  it('stays synthetic below three measured campaigns', () => expect(progressOf(dated(2)).kind).toBe('few'));
  it('draws from three and counts the small ones', () => {
    const p = progressOf([...dated(2), camp({ campaignId: 'x', sent: 3, completedAt: '2026-09-01T10:00:00Z' })]);
    expect(p).toMatchObject({ kind: 'chart', smallCount: 1, clickChange: null, reportChange: null });
  });
  it('states the change since the first campaign only when both ends are solid', () => {
    const list = dated(3); list[0].kpis.clickRate = 0.43; list[2].kpis.clickRate = 0.21;
    expect(progressOf(list)).toMatchObject({ kind: 'chart', clickChange: { from: 0.43, to: 0.21 } });
  });
  it('keeps only finished campaigns, oldest first', () => {
    const list = [camp({ campaignId: 'b', completedAt: '2026-02-01T00:00:00Z' }), camp({ campaignId: 'r', status: 'RUNNING' }), camp({ campaignId: 'a', completedAt: '2026-01-01T00:00:00Z' })];
    expect(finishedCampaigns(list).map((c) => c.campaignId)).toEqual(['a', 'b']);
  });
});

describe('explainDecision — the engine\'s own reasons, in words', () => {
  const latest = camp({ sent: 2, click: 0.5, report: 0 });
  it('explains a kept level on a tiny sample, the example of the brief', () => {
    const e = explainDecision({ reasonCode: 'INSUFFICIENT_SAMPLE', current: 'EASY', next: 'EASY', latest, automatic: true })!;
    expect(e.observed).toContain('2 destinataires');
    expect(e.decision).toBe('Niveau « Facile » maintenu.');
    expect(e.why).toContain(`${ENGINE.minSample} destinataires`);
  });
  it('says "proposera" in manual mode: the person still decides to send', () => {
    const e = explainDecision({ reasonCode: 'STABLE_PERFORMANCE', current: 'MEDIUM', next: 'MEDIUM', latest, automatic: false })!;
    expect(e.decision.startsWith('Humely proposera : niveau')).toBe(true);
  });
  it('reads raise, lower, start and keep from the levels, not from the code alone', () => {
    expect(moveOf('EASY', 'MEDIUM')).toBe('raise');
    expect(moveOf('HARD', 'MEDIUM')).toBe('lower');
    expect(moveOf('EASY', 'EASY', 'INITIAL_CALIBRATION')).toBe('start');
    expect(moveOf('EASY', 'EASY')).toBe('keep');
    expect(explainDecision({ reasonCode: 'VERY_HIGH_CLICK_RATE', current: 'EASY', next: 'EASY', latest: camp({ click: 0.5 }), automatic: true })!.decision).toContain('le plus accessible');
    expect(explainDecision({ reasonCode: 'STRONG_IMPROVEMENT', current: 'EASY', next: 'MEDIUM', latest, automatic: true })!.decision).toBe('Niveau relevé à « Moyenne ».');
  });
  it('returns null for a code it does not know, so the caller shows the engine\'s sentence instead of a guess', () => {
    expect(explainDecision({ reasonCode: 'SOMETHING_NEW', current: 'EASY', next: 'EASY', latest, automatic: true })).toBeNull();
    expect(explainDecision({ reasonCode: undefined, current: 'EASY', next: 'EASY', latest, automatic: true })).toBeNull();
  });
  it('pins the thresholds the wording quotes (the engine\'s: 5 recipients, 25 %, 40 %, 15 %)', () => {
    expect(ENGINE).toMatchObject({ minSample: 5, highClick: 0.25, veryHighClick: 0.4, lowReport: 0.15, improvementWindow: 3 });
  });
});

describe('runLine — one line per run, only real states', () => {
  const run = (over: Partial<RunLike> = {}): RunLike => ({ id: 'r', status: 'COMPLETED', scheduledAt: '2026-10-01T10:00:00Z', campaignId: 'c', targetCount: 14, decisionContext: { difficulty: 'MEDIUM', scenarioName: 'Ctx' }, errorMessage: null, ...over });
  it('shows the result of a finished campaign and prefers the real scenario', () => {
    const l = runLine(run(), camp());
    expect(l).toMatchObject({ state: 'finished', label: 'Terminée', scenario: 'Colis', difficulty: 'EASY', result: { clickRate: 0.21, sent: 14, small: false } });
  });
  it('does not show results while the campaign is still running', () => {
    const l = runLine(run(), camp({ status: 'RUNNING' }));
    expect(l).toMatchObject({ state: 'running', label: 'Campagne en cours', result: null });
  });
  it('says so when a finished campaign measured nobody', () => expect(runLine(run(), camp({ sent: 0 }))).toMatchObject({ state: 'finished', result: null, note: expect.stringContaining('Aucun e-mail') }));
  it('explains a failed, skipped and waiting run', () => {
    expect(runLine(run({ status: 'FAILED', errorMessage: 'SMTP refusé' }), undefined)).toMatchObject({ state: 'failed', note: 'SMTP refusé' });
    expect(runLine(run({ status: 'SKIPPED', campaignId: null, decisionContext: { reason: 'Déjà une proposition' }, resultSummary: { repeats: 3 } }), undefined).note).toBe('Déjà une proposition (constaté 3 fois)');
    expect(runLine(run({ status: 'PLANNED', campaignId: null }), undefined)).toMatchObject({ state: 'proposal', label: 'Proposition en attente' });
  });
  it('falls back on the decision context when the campaign is gone', () => expect(runLine(run(), undefined)).toMatchObject({ state: 'empty', scenario: 'Ctx', difficulty: 'MEDIUM' }));
  it('marks a small campaign', () => expect(runLine(run(), camp({ sent: 2 })).result?.small).toBe(true));
});

describe('dateParts', () => {
  it('reads the day in the zone of the automation, not the reader\'s', () => {
    const p = dateParts('2026-11-23T23:30:00Z', 'Europe/Paris');
    expect(p).toMatchObject({ day: '24', time: '00:30' });
    expect(p.weekday).toBe('mardi');
  });
});
