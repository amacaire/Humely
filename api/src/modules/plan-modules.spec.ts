import { modulesGrantedByPlan } from './plan-modules';
import { PRODUCT_MODULES } from './product-modules-list';

describe('modulesGrantedByPlan', () => {
  it('grants every module for Pro and Entreprise', () => {
    expect(modulesGrantedByPlan('pro')).toEqual(['SIMULATOR', 'TRAINING', 'RISK', 'SENTINEL', ]);
    expect(modulesGrantedByPlan('entreprise')).toEqual(['SIMULATOR', 'TRAINING', 'RISK', 'SENTINEL']);
  });

  it('Essentiel has Simulation, Sensibilisation and Risque humain (global score only: the detail is the `risk.detail` feature); Sentinel is Pro and above', () => {
    expect(modulesGrantedByPlan('essentiel')).toEqual(['SIMULATOR', 'TRAINING', 'RISK']);
    expect(modulesGrantedByPlan('essentiel').includes('SENTINEL')).toBe(false);
  });


  it('grants every module when no plan is recorded yet — a trialing, pre-checkout organization is never restricted by plan', () => {
    expect(modulesGrantedByPlan(null)).toBe(PRODUCT_MODULES);
  });

  it('grants every module for an unrecognized plan id rather than locking out on a guess', () => {
    expect(modulesGrantedByPlan('enterprise-legacy-plan')).toEqual(['SIMULATOR', 'TRAINING', 'RISK', 'SENTINEL']);
  });
});
