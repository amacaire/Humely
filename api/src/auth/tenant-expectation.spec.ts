import { expectedTenantFrom, tenantMismatch } from './tenant-expectation';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

describe('expectedTenantFrom', () => {
  it('reads a UUID, trimmed and lower-cased', () => {
    expect(expectedTenantFrom(`  ${A.toUpperCase()} `)).toBe(A);
  });
  it('takes the first value when the header repeats', () => {
    expect(expectedTenantFrom([A, B])).toBe(A);
  });
  it('ignores anything that is not a UUID — no lock, never a crash', () => {
    for (const bad of [undefined, '', '   ', 'null', 'undefined', '1', `${A}x`, '<script>', ' ; drop']) expect(expectedTenantFrom(bad as string)).toBeNull();
    expect(expectedTenantFrom([])).toBeNull();
  });
});

describe('tenantMismatch', () => {
  it('is false when the tab and the session agree, whatever the case', () => {
    expect(tenantMismatch(A, A)).toBe(false);
    expect(tenantMismatch(A, A.toUpperCase())).toBe(false);
  });
  it('is true when another tab moved the session to a different organisation', () => {
    expect(tenantMismatch(A, B)).toBe(true);
  });
  it('is never true without both sides — no header, or a session with no organisation, is not locked', () => {
    expect(tenantMismatch(null, B)).toBe(false);
    expect(tenantMismatch(A, null)).toBe(false);
    expect(tenantMismatch(A, undefined)).toBe(false);
  });
});
