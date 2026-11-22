import { toDirectoryPerson } from './google-user.mapper';

describe('google-user.mapper', () => {
  const base = { id: '114350823574281234567', primaryEmail: ' Jean.Dupont@Entreprise.fr ', name: { givenName: 'Jean', familyName: 'Dupont', fullName: 'Jean Dupont' }, suspended: false, archived: false, orgUnitPath: '/Ventes/Paris', customerId: 'C03az79cb' };
  it('keeps the minimal fields, normalised', () => {
    expect(toDirectoryPerson({ ...base, organizations: [{ title: 'Commercial', department: '  Ventes ', name: 'ACME', primary: true }] })).toEqual({
      externalId: '114350823574281234567', email: 'jean.dupont@entreprise.fr', firstName: 'Jean', lastName: 'Dupont', active: true,
      jobTitle: 'Commercial', company: 'ACME', department: 'Ventes', orgUnitPath: '/Ventes/Paris',
    });
  });
  it('a suspended or archived account is not active', () => {
    expect(toDirectoryPerson({ ...base, suspended: true })!.active).toBe(false);
    expect(toDirectoryPerson({ ...base, archived: true })!.active).toBe(false);
  });
  it('takes the primary organisation entry, else the first', () => {
    expect(toDirectoryPerson({ ...base, organizations: [{ title: 'A' }, { title: 'B', primary: true }] })!.jobTitle).toBe('B');
    expect(toDirectoryPerson({ ...base, organizations: [{ title: 'A' }, { title: 'B' }] })!.jobTitle).toBe('A');
    expect(toDirectoryPerson({ ...base, organizations: [] })).toMatchObject({ jobTitle: null, company: null, department: null });
  });
  it('falls back on the full name, then on a dash', () => {
    expect(toDirectoryPerson({ ...base, name: { fullName: 'Ana Maria Lima' } })).toMatchObject({ firstName: 'Ana', lastName: 'Maria Lima' });
    expect(toDirectoryPerson({ ...base, name: null })).toMatchObject({ firstName: '—', lastName: '—' });
  });
  it('refuses records without a stable id or a usable address', () => {
    expect(toDirectoryPerson({ ...base, id: null })).toBeNull();
    expect(toDirectoryPerson({ ...base, id: 'abc' })).toBeNull();
    expect(toDirectoryPerson({ ...base, primaryEmail: 'not-an-address' })).toBeNull();
  });
});
