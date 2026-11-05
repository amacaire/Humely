import { bandOf, masteryOf, skillsFromDimensions } from './skills';
import type { DimensionScores } from './types';

const none: DimensionScores = { phishing: null, credential: null, reporting: null, attachment: null, socialEngineering: null, trainingEngagement: null, improvement: null };

describe('skill mastery', () => {
  it('inverts failure rates so a low failure rate means a strong skill', () => {
    expect(masteryOf('phishing', 10)).toBe(90);
    expect(masteryOf('phishing', 80)).toBe(20);
  });

  it('keeps reporting as it is: a high value is a good habit', () => {
    expect(masteryOf('reporting', 90)).toBe(90);
  });

  it('is unknown when nothing was measured', () => {
    expect(masteryOf('phishing', null)).toBeNull();
    expect(bandOf(null)).toBe('NOT_MEASURED');
  });

  it('bands mastery into three honest levels', () => {
    expect(bandOf(80)).toBe('SOLID');
    expect(bandOf(60)).toBe('PRACTICE');
    expect(bandOf(30)).toBe('REINFORCE');
  });

  it('lists the weakest measured skill first and unmeasured ones last', () => {
    const skills = skillsFromDimensions({ ...none, phishing: 10, credential: 80, reporting: 20 });
    expect(skills[0]).toEqual({ key: 'credential', band: 'REINFORCE' });
    expect(skills.find((s) => s.key === 'reporting')).toEqual({ key: 'reporting', band: 'REINFORCE' });
    expect(skills[skills.length - 1].band).toBe('NOT_MEASURED');
  });
});
