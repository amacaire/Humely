import { normalizeEmail, toDirectoryPerson } from './microsoft-user.mapper';

describe('toDirectoryPerson', () => {
  it('prefers the business mailbox and normalises it', () => {
    const person = toDirectoryPerson({ id: 'abc', mail: '  Jean.Dupont@Entreprise.FR ', userPrincipalName: 'jdupont@tenant.onmicrosoft.com', givenName: 'Jean', surname: 'Dupont', accountEnabled: true });
    expect(person).toEqual({ externalId: 'abc', email: 'jean.dupont@entreprise.fr', firstName: 'Jean', lastName: 'Dupont', active: true, jobTitle: null, company: null, department: null });
  });

  it('falls back to the sign-in name only when it is a real address', () => {
    expect(toDirectoryPerson({ id: '1', mail: null, userPrincipalName: 'marie@entreprise.fr' })?.email).toBe('marie@entreprise.fr');
    expect(toDirectoryPerson({ id: '2', mail: null, userPrincipalName: 'service-account' })).toBeNull();
  });

  it('refuses records without a stable identifier or a usable address', () => {
    expect(toDirectoryPerson({ id: '', mail: 'a@b.fr' })).toBeNull();
    expect(toDirectoryPerson({ id: 'x', mail: 'not-an-email' })).toBeNull();
  });

  it('splits the display name when given and surname are missing', () => {
    const person = toDirectoryPerson({ id: 'x', displayName: 'Anne-Marie de la Tour', mail: 'am@entreprise.fr' });
    expect(person?.firstName).toBe('Anne-Marie');
    expect(person?.lastName).toBe('de la Tour');
  });

  it('keeps disabled accounts visible as inactive, and never reads fields outside the minimum set', () => {
    const person = toDirectoryPerson({ id: 'x', mail: 'a@b.fr', accountEnabled: false });
    expect(person?.active).toBe(false);
    // The department is read on purpose (it feeds the automatic department groups); nothing else beyond this list.
    expect(Object.keys(person ?? {}).sort()).toEqual(['active', 'company', 'department', 'email', 'externalId', 'firstName', 'jobTitle', 'lastName']);
  });

  it('reads the department, tidied, for the automatic department groups', () => {
    expect(toDirectoryPerson({ id: 'x', mail: 'a@b.fr', department: '  Finance   et Compta ' })?.department).toBe('Finance et Compta');
    expect(toDirectoryPerson({ id: 'x', mail: 'a@b.fr', department: '   ' })?.department).toBeNull();
  });

  it('uses a dash when no name is available', () => {
    const person = toDirectoryPerson({ id: 'x', mail: 'a@b.fr' });
    expect(person?.firstName).toBe('—');
    expect(person?.lastName).toBe('—');
  });
});

describe('professional attributes', () => {
  it('keeps the job title and the company name of the directory', () => {
    const person = toDirectoryPerson({ id: 'p1', mail: 'a@b.fr', jobTitle: '  Responsable RH ', companyName: 'Acme' });
    expect(person?.jobTitle).toBe('Responsable RH');
    expect(person?.company).toBe('Acme');
  });
  it('stores null when the directory has no value', () => {
    const person = toDirectoryPerson({ id: 'p2', mail: 'a@b.fr', jobTitle: '', companyName: null });
    expect(person?.jobTitle).toBeNull();
    expect(person?.company).toBeNull();
  });
});

describe('guest accounts', () => {
  const guestUpn = 'alexismacaire1_gmail.com#EXT#@alexismacaire1gmail.onmicrosoft.com';

  it('never stores a guest sign-in name as an address', () => {
    expect(toDirectoryPerson({ id: 'g1', mail: null, userPrincipalName: guestUpn, displayName: 'Alexis' })).toBeNull();
  });

  it('recovers the invitation address of a guest from otherMails', () => {
    const person = toDirectoryPerson({ id: 'g3', mail: null, otherMails: ['Alexis.Macaire1@gmail.com'], userPrincipalName: guestUpn });
    expect(person?.email).toBe('alexis.macaire1@gmail.com');
  });

  it('falls back to an emailAddress identity when otherMails is empty', () => {
    const person = toDirectoryPerson({ id: 'g4', mail: null, otherMails: [], identities: [{ signInType: 'federated', issuerAssignedId: 'x' }, { signInType: 'emailAddress', issuerAssignedId: 'alexis@gmail.com' }], userPrincipalName: guestUpn });
    expect(person?.email).toBe('alexis@gmail.com');
  });

  it('keeps a guest only when Microsoft gives a real mailbox', () => {
    const person = toDirectoryPerson({ id: 'g2', mail: 'alexis@gmail.com', userPrincipalName: guestUpn, givenName: 'Alexis', surname: 'M' });
    expect(person?.email).toBe('alexis@gmail.com');
  });
});

describe('normalizeEmail', () => {
  it('trims, lowercases and rejects malformed values', () => {
    expect(normalizeEmail('  A@B.FR ')).toBe('a@b.fr');
    expect(normalizeEmail('a@b')).toBeNull();
    expect(normalizeEmail(undefined)).toBeNull();
  });
});
