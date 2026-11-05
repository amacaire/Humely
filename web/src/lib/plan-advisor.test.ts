import { describe, expect, it } from 'vitest';
import { ADVISOR_QUESTIONS, recommendPlan } from './plan-advisor';

describe('recommendPlan', () => {
  it('returns null while any question is unanswered', () => {
    expect(recommendPlan([])).toBeNull();
    expect(recommendPlan(['essentiel'])).toBeNull();
    expect(recommendPlan(['essentiel', 'pro'])).toBeNull();
    expect(recommendPlan(['essentiel', undefined, 'pro'])).toBeNull();
  });

  it('recommends essentiel when a majority of answers point there', () => {
    expect(recommendPlan(['essentiel', 'essentiel', 'pro'])).toBe('essentiel');
    expect(recommendPlan(['essentiel', 'essentiel', 'essentiel'])).toBe('essentiel');
  });

  it('recommends pro when a majority of answers point there', () => {
    expect(recommendPlan(['pro', 'pro', 'essentiel'])).toBe('pro');
    expect(recommendPlan(['pro', 'pro', 'pro'])).toBe('pro');
  });

  it('ignores any extra trailing answers beyond the question count', () => {
    expect(recommendPlan(['essentiel', 'essentiel', 'pro', 'pro'])).toBe('essentiel');
  });
});

describe('ADVISOR_QUESTIONS', () => {
  it('has an odd number of questions, so a majority always exists (no tie-breaking needed)', () => {
    expect(ADVISOR_QUESTIONS.length % 2).toBe(1);
  });

  it('gives each question exactly one essentiel and one pro option', () => {
    for (const q of ADVISOR_QUESTIONS) {
      const plans = q.options.map((o) => o.plan).sort();
      expect(plans).toEqual(['essentiel', 'pro']);
    }
  });
});
