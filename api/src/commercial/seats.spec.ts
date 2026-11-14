import { ERASED_EMAIL_SUFFIX, SEAT_LIMIT_SQLSTATE, canAdd, isBillableEmployee, isSeatLimitError, seatStatus, shortfall } from './seats';

describe('commercial/seats — who is billable', () => {
  const person = { status: 'ACTIVE', deletedAt: null as Date | null, email: 'a@example.com' };
  it('counts an active, non-archived, real person', () => expect(isBillableEmployee(person)).toBe(true));
  it('does not count a deactivated person', () => expect(isBillableEmployee({ ...person, status: 'INACTIVE' })).toBe(false));
  it('does not count an archived person', () => expect(isBillableEmployee({ ...person, deletedAt: new Date() })).toBe(false));
  it('does not count an erased tombstone', () => expect(isBillableEmployee({ ...person, email: `erased-1${ERASED_EMAIL_SUFFIX}` })).toBe(false));
  it('counts again once reactivated or restored', () => {
    expect(isBillableEmployee({ ...person, status: 'ACTIVE', deletedAt: null })).toBe(true);
  });
});

describe('commercial/seats — headroom', () => {
  it('has no cap → everything fits', () => {
    expect(seatStatus(40, null)).toMatchObject({ available: null, overLimit: false, usedPercent: null });
    expect(canAdd(40, null, 1000)).toBe(true);
    expect(shortfall(40, null, 1000)).toBe(0);
  });
  it('reports room, exact fill and overflow', () => {
    expect(seatStatus(20, 25)).toMatchObject({ available: 5, overLimit: false, usedPercent: 80 });
    expect(seatStatus(25, 25)).toMatchObject({ available: 0, overLimit: false, usedPercent: 100 });
    expect(seatStatus(30, 25)).toMatchObject({ available: 0, overLimit: true, usedPercent: 100 });
  });
  it('boundary: exactly the cap fits, one more does not', () => {
    expect(canAdd(24, 25, 1)).toBe(true);
    expect(canAdd(25, 25, 1)).toBe(false);
    expect(shortfall(23, 25, 5)).toBe(3);
  });
  it('recognises the database error, wrapped or not', () => {
    expect(isSeatLimitError({ code: SEAT_LIMIT_SQLSTATE })).toBe(true);
    expect(isSeatLimitError({ cause: { code: SEAT_LIMIT_SQLSTATE } })).toBe(true);
    expect(isSeatLimitError({ code: '23505' })).toBe(false);
    expect(isSeatLimitError(null)).toBe(false);
  });
});
