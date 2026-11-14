import { deriveActions, deriveFindings, deriveVerdict, type RulesInput } from './report-rules';
import { reactionPartitionOf } from './reactions';

const base = (over: Partial<RulesInput> = {}): RulesInput => ({
  scope: 'organization', scopeLabel: 'l’ensemble de l’organisation', sent: 100, persons: 40,
  counts: { clicked: 20, submitted: 0, reported: 25 }, submissionBase: 100, rates: { click: 0.2, submission: 0, report: 0.25 },
  reactions: null, people: null, timing: null, excluded: null, groups: [], campaigns: [], comparison: null, followUp: null,
  hasLandingPage: null, landingCampaigns: null, redFlags: [], ...over,
});
const flat = (s: string) => s.replace(/\u00a0/g, ' ');
const ids = (i: RulesInput) => deriveFindings(i).map((f) => f.id);

describe('findings — small samples never produce a conclusion', () => {
  it('under 10 sends: no alert, no comparison, no recommendation — only the sample warning (and a plain fact for a submission)', () => {
    const i = base({ sent: 3, counts: { clicked: 1, submitted: 0, reported: 0 }, rates: { click: 0.333, submission: 0, report: 0 }, groups: [{ name: 'G', people: 6, sent: 9, clickRate: 0.9 }], comparison: { label: 'x', previousSent: 40, previousScore: 90, score: 40, sameScope: true } });
    expect(ids(i)).toEqual(['sample']);
    expect(deriveActions(i)).toEqual([]);
    expect(deriveVerdict(i, deriveFindings(i)).reliability).toBe('insufficient');
    expect(deriveVerdict(i, deriveFindings(i)).text).toContain('Échantillon trop réduit');
  });

  it('a single submission in a tiny sample is stated as a fact, never as a rate verdict or an action', () => {
    const i = base({ sent: 4, counts: { clicked: 2, submitted: 1, reported: 0 }, submissionBase: 4, rates: { click: 0.5, submission: 0.25, report: 0 } });
    expect(ids(i)).toEqual(['sample', 'credentials-fact']);
    expect(deriveFindings(i).find((f) => f.id === 'credentials-fact')!.tone).toBe('neutral');
    expect(deriveActions(i)).toEqual([]);
  });

  it('indicative samples (10–29 sends) carry "indicatif" next to every threshold finding', () => {
    const i = base({ sent: 18, counts: { clicked: 6, submitted: 0, reported: 1 }, rates: { click: 0.33, submission: 0, report: 0.06 } });
    const f = deriveFindings(i);
    expect(f.find((x) => x.id === 'click-over')!.text).toContain('indicatif');
    expect(f.find((x) => x.id === 'report-low')!.text).toContain('indicatif');
    expect(deriveVerdict(i, f).text).toContain('Résultats indicatifs');
  });

  it('reliable samples carry no "indicatif" caveat', () => {
    const f = deriveFindings(base({ sent: 107, counts: { clicked: 40, submitted: 0, reported: 5 }, rates: { click: 0.37, submission: 0, report: 0.05 } }));
    expect(f.every((x) => !/indicatif/i.test(x.text))).toBe(true);
  });
});

describe('findings — thresholds are strict and shared', () => {
  it('click above 25 % (strictly), submission above 10 % of the measurable sends, report below 15 % (strictly)', () => {
    expect(ids(base({ rates: { click: 0.25, submission: 0, report: 0.15 } }))).toEqual(expect.arrayContaining(['click-under', 'report-ok']));
    expect(ids(base({ counts: { clicked: 26, submitted: 0, reported: 14 }, rates: { click: 0.26, submission: 0, report: 0.14 } }))).toEqual(expect.arrayContaining(['click-over', 'report-low']));
  });

  it('the submission threshold is applied to the sends that COULD produce a submission, not to all sends', () => {
    // 3 submissions: 3/30 = 10 % on the 30 sends with a page (not over), but 3/100 on all sends would be even lower — here the base decides.
    const notOver = deriveFindings(base({ counts: { clicked: 20, submitted: 3, reported: 25 }, submissionBase: 30 })).find((f) => f.id === 'credentials')!;
    expect(flat(notOver.text)).not.toContain('au-dessus du seuil');
    const over = deriveFindings(base({ counts: { clicked: 20, submitted: 4, reported: 25 }, submissionBase: 30 })).find((f) => f.id === 'credentials')!;
    expect(flat(over.text)).toContain('au-dessus du seuil de vigilance de 10');
    expect(flat(over.text)).toContain('4 sur 30 envois comportant une page de simulation');
  });

  it('never asserts a cause the events do not prove', () => {
    const everything = [
      ...deriveFindings(base({ counts: { clicked: 30, submitted: 2, reported: 3 }, rates: { click: 0.3, submission: 0.02, report: 0.03 }, groups: [{ name: 'Compta', people: 8, sent: 40, clickRate: 0.5 }] })),
    ].map((f) => f.text).join(' ');
    expect(flat(everything)).not.toMatch(/reconnue|abandonnée|particulièrement|significati|réflexe|n’ont pas alerté|équipe sécurité/);
  });
});

describe('findings — a campaign without a page to type on', () => {
  it('says that no submission could be measured instead of presenting zero as a result', () => {
    const f = deriveFindings(base({ scope: 'campaign', hasLandingPage: false, submissionBase: 0 }));
    expect(f.find((x) => x.id === 'no-landing')!.text).toContain('L’absence de saisie n’est pas une mesure');
    expect(f.some((x) => x.id === 'credentials')).toBe(false);
  });
});

describe('findings — groups', () => {
  it('flags only groups with enough sends and at least 15 points above the whole', () => {
    const groups = [
      { name: 'Commercial', people: 11, sent: 33, clickRate: 0.46 }, // +26 points, usable
      { name: 'Direction', people: 6, sent: 7, clickRate: 0.9 }, // huge gap but 7 sends: not compared
      { name: 'Support', people: 9, sent: 27, clickRate: 0.28 }, // +8: under the gap
    ];
    const f = deriveFindings(base({ groups }));
    const over = f.find((x) => x.id === 'groups-over')!;
    expect(flat(over.text)).toContain('« Commercial »');
    expect(flat(over.text)).not.toContain('Direction');
    expect(flat(over.text)).not.toContain('Support');
    expect(flat(f.find((x) => x.id === 'groups-thin')!.text)).toContain('1 groupe compte moins de 10 envois');
    expect(flat(deriveActions(base({ groups })).find((a) => a.id === 'groups')!.action)).toContain('« Commercial »');
  });
});

describe('findings — comparisons need both sides', () => {
  const cmp = (previousSent: number, previousScore = 70, score = 80) => ({ label: 'la période précédente', previousSent, previousScore, score, sameScope: true });
  it('states a score change of 8 points or more between two usable samples', () => {
    expect(ids(base({ comparison: cmp(60) }))).toContain('score-change');
    expect(ids(base({ comparison: cmp(60, 75, 82) }))).not.toContain('score-change'); // +7
  });
  it('never compares with a previous sample that is insufficient', () => {
    expect(ids(base({ comparison: cmp(4) }))).not.toContain('score-change');
  });
  it('says the scenario and recipients differ when the comparison is not like for like (campaign vs previous campaign)', () => {
    const f = deriveFindings(base({ scope: 'campaign', comparison: { label: 'la campagne « A »', previousSent: 36, previousScore: 70, score: 84, sameScope: false } })).find((x) => x.id === 'score-change')!;
    expect(flat(f.text)).toContain('pas une mesure de progression');
    expect(flat(f.text)).not.toMatch(/significati/);
  });
});

describe('recommendations — each one is justified by a figure of the report', () => {
  it('a report with nothing above a threshold generates no recommendation', () => {
    expect(deriveActions(base({ rates: { click: 0.1, submission: 0, report: 0.4 }, counts: { clicked: 10, submitted: 0, reported: 40 } }))).toEqual([]);
  });

  it('every action carries the six elements the client needs, and none is presented as certain', () => {
    const actions = deriveActions(base({
      counts: { clicked: 40, submitted: 3, reported: 5 }, submissionBase: 80, rates: { click: 0.4, submission: 0.0375, report: 0.05 },
      people: { distinct: 40, clickedAtLeastOnce: 20, submittedAtLeastOnce: 3, reportedAtLeastOnce: 5, clickedInSeveralCampaigns: 4 },
      groups: [{ name: 'Commercial', people: 11, sent: 33, clickRate: 0.7 }], followUp: { assigned: 0, completed: 0 },
    }));
    expect(actions.map((a) => a.id)).toEqual(['credentials', 'groups', 'training-assign', 'report']);
    for (const a of actions) {
      for (const key of ['action', 'trigger', 'figure', 'scope', 'expected', 'measure'] as const) expect(a[key].length).toBeGreaterThan(10);
      expect(flat(a.figure)).toMatch(/\d/);
      expect(a.horizon === null || a.horizon.startsWith('Suggestion')).toBe(true);
      expect(flat(a.expected)).not.toMatch(/\b(sera|seront|garantit|assure|certainement)\b/i);
    }
    expect(actions.map((a) => a.priority)).toEqual([1, 2, 3, 4]);
  });

  it('never names a person and says who the action concerns only by count', () => {
    const [a] = deriveActions(base({ counts: { clicked: 20, submitted: 2, reported: 25 }, people: { distinct: 40, clickedAtLeastOnce: 9, submittedAtLeastOnce: 2, reportedAtLeastOnce: 10, clickedInSeveralCampaigns: 0 } }));
    expect(flat(a.scope)).toContain('2 personnes');
    expect(flat(a.scope)).toContain('non nommées');
  });

  it('the low-report action does not presume why: Humely cannot know whether the reporting channel is deployed', () => {
    const a = deriveActions(base({ counts: { clicked: 20, submitted: 0, reported: 5 }, rates: { click: 0.2, submission: 0, report: 0.05 } })).find((x) => x.id === 'report')!;
    expect(flat(a.caveat ?? '')).toContain('Humely ne sait pas si le canal de signalement est déployé');
  });

  it('asks to chase unfinished trainings only when at least five were assigned and under half are done', () => {
    const f = (assigned: number, completed: number) => deriveActions(base({ people: null, counts: { clicked: 5, submitted: 0, reported: 25 }, followUp: { assigned, completed } })).map((a) => a.id);
    expect(f(10, 4)).toContain('training-complete');
    expect(f(10, 5)).not.toContain('training-complete');
    expect(f(4, 0)).not.toContain('training-complete');
  });

  it('does not ask to assign a training for a lone clicker, but does when someone typed credentials', () => {
    const lone = deriveActions(base({ counts: { clicked: 2, submitted: 0, reported: 25 }, followUp: { assigned: 0, completed: 0 } })).map((a) => a.id);
    expect(lone).not.toContain('training-assign');
    const typed = deriveActions(base({ counts: { clicked: 2, submitted: 1, reported: 25 }, followUp: { assigned: 0, completed: 0 } })).map((a) => a.id);
    expect(typed).toContain('training-assign');
  });

  it('for a campaign, the click action cites the scenario’s own red flags, and is not worded for several scenarios', () => {
    const a = deriveActions(base({ scope: 'campaign', scopeLabel: 'cette campagne', counts: { clicked: 40, submitted: 0, reported: 25 }, rates: { click: 0.4, submission: 0, report: 0.25 }, redFlags: ['URL suspecte', 'Urgence'] })).find((x) => x.id === 'click')!;
    expect(flat(a.action)).toContain('URL suspecte');
    expect(flat(a.action)).not.toContain('scénarios');
  });
});

describe('verdict', () => {
  it('is built from the findings that fired, and positive when nothing does', () => {
    const quiet = base({ counts: { clicked: 10, submitted: 0, reported: 40 }, rates: { click: 0.1, submission: 0, report: 0.4 } });
    const v = deriveVerdict(quiet, deriveFindings(quiet));
    expect(v.tone).toBe('positive');
    expect(flat(v.text)).toContain('Aucun indicateur ne dépasse les seuils de vigilance');
    const loud = base({ counts: { clicked: 40, submitted: 2, reported: 5 }, submissionBase: 100, rates: { click: 0.4, submission: 0.02, report: 0.05 } });
    const w = deriveVerdict(loud, deriveFindings(loud));
    expect(w.tone).toBe('attention');
    expect(flat(w.text)).toContain('taux de clic au-dessus du seuil');
    expect(flat(w.text)).toContain('2 saisies d’identifiants');
    expect(flat(w.text)).toContain('taux de signalement sous le seuil');
  });

  it('is deterministic: the same figures give the same words', () => {
    const i = base({ counts: { clicked: 40, submitted: 2, reported: 5 }, rates: { click: 0.4, submission: 0.02, report: 0.05 } });
    expect(JSON.stringify([deriveFindings(i), deriveActions(i)])).toBe(JSON.stringify([deriveFindings(i), deriveActions(i)]));
  });
});

describe('findings — reports before and after the mistake', () => {
  it('says how many reports came after a click or a submission', () => {
    const reactions = reactionPartitionOf({ REPORTED: 21, IGNORED: 32, OPENED_ONLY: 33, CLICKED_OR_VISITED: 19, SUBMITTED: 2 }, { reportedFirst: 21, reportedAfterClick: 4, reportedAfterSubmit: 1 });
    const f = deriveFindings(base({ reactions, counts: { clicked: 21, submitted: 2, reported: 26 } })).find((x) => x.id === 'report-after')!;
    expect(flat(f.text)).toContain('5 signalements sur 26');
    expect(flat(f.text)).toContain('après l’erreur');
  });
});
