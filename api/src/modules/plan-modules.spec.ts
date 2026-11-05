import { modulesGrantedByPlan } from './plan-modules';
import { PRODUCT_MODULES } from './product-modules-list';

describe('modulesGrantedByPlan', () => {
  it('grants every module for the full-bundle plans', () => {
    expect(modulesGrantedByPlan('essentiel')).toEqual(['SIMULATOR', 'TRAINING', 'RISK', 'SENTINEL']);
    expect(modulesGrantedByPlan('pro')).toEqual(['SIMULATOR', 'TRAINING', 'RISK', 'SENTINEL']);
  });

  it('grants only TRAINING for the standalone Académie plan', () => {
    expect(modulesGrantedByPlan('academie')).toEqual(['TRAINING']);
  });

  it('never grants SIMULATOR or RISK on the Académie plan', () => {
    const granted = modulesGrantedByPlan('academie');
    expect(granted.includes('SIMULATOR')).toBe(false);
    expect(granted.includes('RISK')).toBe(false);
    expect(granted.includes('SENTINEL')).toBe(false);
  });

  it('grants every module when no plan is recorded yet — a trialing, pre-checkout organization is never restricted by plan', () => {
    expect(modulesGrantedByPlan(null)).toBe(PRODUCT_MODULES);
  });

  it('grants every module for an unrecognized plan id rather than locking out on a guess', () => {
    expect(modulesGrantedByPlan('enterprise-legacy-plan')).toEqual(['SIMULATOR', 'TRAINING', 'RISK', 'SENTINEL']);
  });
});
