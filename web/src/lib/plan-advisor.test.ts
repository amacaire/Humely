import { describe, expect, it } from 'vitest';
import { ADVISOR_QUESTIONS, GOVERNANCE_QUESTION_ID, recommendPlan } from './plan-advisor';

const NO_GOVERNANCE = 'pro' as const;

describe('recommendPlan', () => {
  it('returns null while any question is unanswered', () => {
    expect(recommendPlan([])).toBeNull();
    expect(recommendPlan(['essentiel'])).toBeNull();
    expect(recommendPlan(['essentiel', 'pro', 'pro'])).toBeNull();
    expect(recommendPlan(['essentiel', undefined, 'pro', NO_GOVERNANCE])).toBeNull();
  });

  it('recommends essentiel when a majority of the Essentiel / Pro answers point there', () => {
    expect(recommendPlan(['essentiel', 'essentiel', 'pro', NO_GOVERNANCE])).toBe('essentiel');
    expect(recommendPlan(['essentiel', 'essentiel', 'essentiel', NO_GOVERNANCE])).toBe('essentiel');
  });

  it('recommends pro when a majority of the Essentiel / Pro answers point there', () => {
    expect(recommendPlan(['pro', 'pro', 'essentiel', NO_GOVERNANCE])).toBe('pro');
    expect(recommendPlan(['pro', 'pro', 'pro', NO_GOVERNANCE])).toBe('pro');
  });

  it('recommends entreprise whenever the governance question is answered yes, whatever the others say', () => {
    expect(recommendPlan(['essentiel', 'essentiel', 'essentiel', 'entreprise'])).toBe('entreprise');
    expect(recommendPlan(['pro', 'pro', 'pro', 'entreprise'])).toBe('entreprise');
  });

  it('the governance answer "no" never counts as a vote for Pro', () => {
    expect(recommendPlan(['essentiel', 'essentiel', 'pro', 'pro'])).toBe('essentiel');
  });

  it('ignores any extra trailing answers beyond the question count', () => {
    expect(recommendPlan(['essentiel', 'essentiel', 'pro', NO_GOVERNANCE, 'entreprise'])).toBe('essentiel');
  });
});

describe('ADVISOR_QUESTIONS', () => {
  it('has an odd number of voting questions, so a majority always exists (the governance question does not vote)', () => {
    expect(ADVISOR_QUESTIONS.filter((q) => q.id !== GOVERNANCE_QUESTION_ID).length % 2).toBe(1);
  });

  it('gives each Essentiel / Pro question exactly one of each, and the governance question Pro (no) and Entreprise (yes)', () => {
    for (const q of ADVISOR_QUESTIONS) {
      const plans = q.options.map((o) => o.plan).sort();
      expect(plans).toEqual(q.id === GOVERNANCE_QUESTION_ID ? ['entreprise', 'pro'] : ['essentiel', 'pro']);
    }
  });
});
