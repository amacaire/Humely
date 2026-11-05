import { NAME_PART_MAX, fullName, normalizeNamePart, splitFullName } from './person-name';

describe('person name', () => {
  it('trims and collapses spaces, so a blank part is empty (refused as a first name by the DTO)', () => {
    expect(normalizeNamePart('  Marie   Claire ')).toBe('Marie Claire');
    expect(normalizeNamePart('   ')).toBe('');
    expect(normalizeNamePart(42)).toBe(42);
  });
  it('composes the displayed name from the two stored parts, as typed', () => {
    expect(fullName('Marie Claire', 'Dupont')).toBe('Marie Claire Dupont');
    expect(fullName('Madonna', '')).toBe('Madonna');
  });
  it('splits a one-field signup name once: first word / the rest, each within its column', () => {
    expect(splitFullName(' Jean  Paul Belmondo ')).toEqual({ firstName: 'Jean', lastName: 'Paul Belmondo' });
    expect(splitFullName('Madonna')).toEqual({ firstName: 'Madonna', lastName: '' });
    const long = splitFullName(`${'a'.repeat(150)} ${'b'.repeat(150)}`);
    expect(long.firstName.length).toBe(NAME_PART_MAX);
    expect(long.lastName.length).toBe(NAME_PART_MAX);
    expect(fullName(long.firstName, long.lastName).length).toBeLessThanOrEqual(255);
  });
});
