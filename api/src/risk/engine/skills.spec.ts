import { skillsFromDimensions } from './skills';
import type { DimensionScores } from './types';

const none: DimensionScores = { phishing: null, credential: null, reporting: null, trainingEngagement: null, improvement: null };

describe('skills of the person\'s own page', () => {
  it('shows exactly the four behaviours', () => {
    expect(skillsFromDimensions(none).map((s) => s.key).sort()).toEqual(['credentials', 'learn', 'recognize', 'report']);
  });

  it('is all « not measured » when nothing was measured — never a weak skill', () => {
    expect(skillsFromDimensions(none).every((s) => s.band === 'NOT_MEASURED')).toBe(true);
  });

  it('lists the weakest measured behaviour first and the unmeasured ones last', () => {
    const skills = skillsFromDimensions({ ...none, phishing: 10, credential: 80, reporting: 20 });
    expect(skills[0]).toEqual({ key: 'credentials', band: 'REINFORCE' });
    expect(skills[skills.length - 1]).toEqual({ key: 'learn', band: 'NOT_MEASURED' });
  });

  it('reads « reporting » as the model does: a high value means the person rarely reports', () => {
    // Verified by running the engine: 4 reports out of 4 simulations → reporting = 30 (the model's prior is cautious with a few simulations); 0 out of 4 → 85.
    expect(skillsFromDimensions({ ...none, reporting: 30 }).find((s) => s.key === 'report')?.band).toBe('PRACTICE');
    expect(skillsFromDimensions({ ...none, reporting: 20 }).find((s) => s.key === 'report')?.band).toBe('SOLID');
    expect(skillsFromDimensions({ ...none, reporting: 85 }).find((s) => s.key === 'report')?.band).toBe('REINFORCE');
  });
});
