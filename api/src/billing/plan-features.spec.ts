import { planIncludes } from './plan-features';

describe('planIncludes', () => {
  it('reserves the Cyber League (rankings) to the Pro plan', () => {
    expect(planIncludes('pro', 'LEAGUE')).toBe(true);
    expect(planIncludes('essentiel', 'LEAGUE')).toBe(false);
    expect(planIncludes('academie', 'LEAGUE')).toBe(false);
  });
  it('never restricts before a checkout (trial) or for an unknown plan id — same rule as the modules', () => {
    expect(planIncludes(null, 'LEAGUE')).toBe(true);
    expect(planIncludes(undefined, 'LEAGUE')).toBe(true);
    expect(planIncludes('legacy-plan', 'LEAGUE')).toBe(true);
  });
});
