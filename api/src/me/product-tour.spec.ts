import { stepToStore, tourView } from './product-tour';

describe('tourView', () => {
  it('starts by itself for an account never offered the tour', () => {
    expect(tourView(undefined)).toEqual({ status: 'NOT_STARTED', stepId: null, autoStart: true, resumable: false });
  });

  it('never starts by itself again once a row exists, whatever its status', () => {
    for (const status of ['IN_PROGRESS', 'COMPLETED', 'DISMISSED'] as const) expect(tourView({ status, stepId: 'risk' }).autoStart).toBe(false);
  });

  it('offers to resume a tour left half-way, closed or interrupted', () => {
    expect(tourView({ status: 'IN_PROGRESS', stepId: 'academy' }).resumable).toBe(true);
    expect(tourView({ status: 'DISMISSED', stepId: 'academy' }).resumable).toBe(true);
  });

  it('offers nothing to resume when finished, or when no step was reached', () => {
    expect(tourView({ status: 'COMPLETED', stepId: null }).resumable).toBe(false);
    expect(tourView({ status: 'COMPLETED', stepId: 'academy' }).resumable).toBe(false);
    expect(tourView({ status: 'DISMISSED', stepId: null }).resumable).toBe(false);
  });
});

describe('stepToStore', () => {
  it('forgets the step once the tour is finished', () => {
    expect(stepToStore('COMPLETED', 'last')).toBeNull();
  });
  it('keeps the step it stopped on otherwise', () => {
    expect(stepToStore('DISMISSED', 'academy')).toBe('academy');
    expect(stepToStore('IN_PROGRESS', undefined)).toBeNull();
  });
});
