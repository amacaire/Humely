import { BEHAVIOR_KEYS, MATURITY_THRESHOLDS, bandOf, behaviorMastery, behaviorToWorkOn, behaviorWeightPercents, behaviorsFromDimensions, describeObservations, maturityOf } from './behaviors';
import { HRM_V1 } from './config';
import { DIMENSION_KEYS, type DimensionScores } from './types';

const none: DimensionScores = { phishing: null, credential: null, reporting: null, trainingEngagement: null, improvement: null };

describe('maturity', () => {
  it('is 100 minus the risk index, and stays unknown when there is no index', () => {
    expect(maturityOf(0)).toBe(100);
    expect(maturityOf(24)).toBe(76);
    expect(maturityOf(80)).toBe(20);
    expect(maturityOf(null)).toBeNull();
    expect(maturityOf(Number.NaN)).toBeNull();
  });

  it('bands with two documented thresholds shared by the headline and every behaviour', () => {
    expect(MATURITY_THRESHOLDS).toEqual({ solid: 75, practice: 50 });
    expect(bandOf(75)).toBe('SOLID');
    expect(bandOf(74)).toBe('PRACTICE');
    expect(bandOf(50)).toBe('PRACTICE');
    expect(bandOf(49)).toBe('REINFORCE');
    expect(bandOf(null)).toBe('NOT_MEASURED');
  });
});

describe('the four behaviours', () => {
  it('has the weights of the model dimensions it reads, adding up to 100', () => {
    const percents = behaviorWeightPercents(HRM_V1);
    expect(Object.values(percents).reduce((a, b) => a + b, 0)).toBe(100);
    // credential 45/120, phishing 25/120, reporting 20/120, training+improvement 30/120
    expect(percents).toEqual({ recognize: 21, credentials: 37, report: 17, learn: 25 });
    expect(HRM_V1.dimensionWeights).not.toHaveProperty('attachment');
    expect(HRM_V1.dimensionWeights).not.toHaveProperty('socialEngineering');
    expect([...DIMENSION_KEYS]).toEqual(['phishing', 'credential', 'reporting', 'trainingEngagement', 'improvement']);
  });

  it('reads a risk dimension as a mastery (higher is better)', () => {
    expect(behaviorMastery('recognize', { ...none, phishing: 20 })).toBe(80);
    expect(behaviorMastery('credentials', { ...none, credential: 70 })).toBe(30);
    expect(behaviorMastery('report', { ...none, reporting: 30 })).toBe(70);
  });

  it('averages « se former » over the dimensions actually measured, with the model weights', () => {
    // training 40 (weight 10 → mastery 60) and improvement 20 (weight 20 → mastery 80): (60·10 + 80·20) / 30 = 73.3
    expect(behaviorMastery('learn', { ...none, trainingEngagement: 40, improvement: 20 })).toBe(73);
    // only one measured: the other is left out, not counted as zero
    expect(behaviorMastery('learn', { ...none, trainingEngagement: 40 })).toBe(60);
    expect(behaviorMastery('learn', { ...none, improvement: 20 })).toBe(80);
  });

  it('keeps a dimension that was not measured apart from a bad result', () => {
    const readings = behaviorsFromDimensions({ ...none, phishing: 90 });
    expect(readings.find((b) => b.key === 'recognize')).toMatchObject({ mastery: 10, band: 'REINFORCE' });
    for (const key of ['credentials', 'report', 'learn']) expect(readings.find((b) => b.key === key)).toMatchObject({ mastery: null, band: 'NOT_MEASURED' });
    expect(readings).toHaveLength(BEHAVIOR_KEYS.length);
  });

  it('points to the weakest measured behaviour, and to none when nothing is measured', () => {
    expect(behaviorToWorkOn(none)).toBeNull();
    expect(behaviorToWorkOn({ ...none, phishing: 30, credential: 80, reporting: 40 })?.key).toBe('credentials');
  });
});

describe('observations are facts, not judgements', () => {
  const base = { exposures90: 4, clicks90: 2, credential90: 0, reported90: 1, trainingAssigned: 3, trainingCompleted: 2, pendingTrainings: 1, retestSuccess: 1, retestFailure: 0 };

  it('counts what happened', () => {
    const facts = describeObservations(base);
    expect(facts[0]).toBe('A interagi avec le lien dans 2 simulations sur 4 (90 derniers jours).');
    expect(facts).toContain('A signalé 1 simulation sur 4.');
    expect(facts).toContain('A terminé 2 formations sur 3 assignées (1 en attente).');
  });

  it('never uses a judgemental word', () => {
    const text = describeObservations({ ...base, clicks90: 4, reported90: 0 }).join(' ').toLowerCase();
    for (const word of ['vigilan', 'négligen', 'dangereu', 'coupable', 'faute', 'mauvais', 'risqué', 'à risque']) expect(text).not.toContain(word);
  });

  it('says nothing when there is nothing to say', () => {
    expect(describeObservations({ ...base, exposures90: 0, clicks90: 0, reported90: 0, trainingAssigned: 0, trainingCompleted: 0, pendingTrainings: 0, retestSuccess: 0 })).toEqual([]);
  });
});
