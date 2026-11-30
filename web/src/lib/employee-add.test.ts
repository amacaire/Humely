import { describe, expect, it } from 'vitest';
import { departmentKey, emailState, extractEmail, knownDepartments, matchDepartment, missingFields, missingSentence, normalizeDepartment, searchByName } from './employee-add';

describe('extractEmail / emailState', () => {
  it('keeps an address as typed, and reads one out of a pasted contact', () => {
    expect(extractEmail('  marie@x.fr ')).toBe('marie@x.fr');
    expect(extractEmail('Marie Dupont <marie.dupont@x.fr>')).toBe('marie.dupont@x.fr');
    expect(extractEmail('mailto:marie@x.fr')).toBe('marie@x.fr');
  });
  it('names the three states', () => {
    expect(emailState('')).toBe('empty');
    expect(emailState('   ')).toBe('empty');
    expect(emailState('marie@x')).toBe('invalid');
    expect(emailState('marie dupont@x.fr')).toBe('invalid');
    expect(emailState('Marie Dupont <marie@x.fr>')).toBe('valid');
  });
});

describe('missingFields / missingSentence', () => {
  it('lists what is missing, in the order of the form', () => {
    expect(missingFields({ firstName: '', lastName: ' ', email: 'x' })).toEqual(['firstName', 'lastName', 'email']);
    expect(missingFields({ firstName: 'A', lastName: 'B', email: 'a@b.fr' })).toEqual([]);
  });
  it('says it in a sentence', () => {
    expect(missingSentence(['email'])).toBe('Pour ajouter la personne, indiquez : une adresse e-mail valide.');
    expect(missingSentence(['firstName', 'lastName', 'email'])).toBe('Pour ajouter la personne, indiquez : le prénom, le nom et une adresse e-mail valide.');
    expect(missingSentence(['firstName', 'email'])).toBe('Pour ajouter la personne, indiquez : le prénom et une adresse e-mail valide.');
  });
});

describe('departments', () => {
  const inUse = [{ department: 'Support', count: 4 }, { department: 'Finance', count: 2 }];
  const groups = [{ name: 'Finance (auto)', departmentRule: 'finance' }, { name: 'RH (auto)', departmentRule: 'Ressources humaines' }, { name: 'Direction' }];
  const known = knownDepartments(inUse, groups);

  it('normalises like the API', () => {
    expect(normalizeDepartment('  Finance   et  Compta ')).toBe('Finance et Compta');
    expect(departmentKey('FINANCE')).toBe(departmentKey('finance'));
  });
  it('merges the departments in use with those an automatic group follows, never inventing one', () => {
    expect(known).toEqual([
      { name: 'Support', count: 4, group: null },
      { name: 'Finance', count: 2, group: 'Finance (auto)' },
      { name: 'Ressources humaines', count: 0, group: 'RH (auto)' },
    ]);
    expect(knownDepartments([], [{ name: 'Direction' }])).toEqual([]);
  });
  it('tells what a typed department means', () => {
    expect(matchDepartment('', known)).toEqual({ kind: 'empty' });
    expect(matchDepartment('  ', known)).toEqual({ kind: 'empty' });
    expect(matchDepartment('FINANCE', known)).toEqual({ kind: 'with-group', canonical: 'Finance', group: 'Finance (auto)' });
    expect(matchDepartment('support', known)).toEqual({ kind: 'existing', canonical: 'Support' });
    expect(matchDepartment('  Logistique  ', known)).toEqual({ kind: 'new', canonical: 'Logistique' });
  });
});

describe('searchByName', () => {
  const items = [{ name: 'Site Lyon' }, { name: 'Lyon Sud' }, { name: 'Comité sécurité' }, { name: 'IT' }];
  it('finds by what the name contains, accent- and case-blind, starts first', () => {
    expect(searchByName(items, 'lyon').map((i) => i.name)).toEqual(['Lyon Sud', 'Site Lyon']);
    expect(searchByName(items, 'SECURITE').map((i) => i.name)).toEqual(['Comité sécurité']);
    expect(searchByName(items, '  ')).toBe(items);
    expect(searchByName(items, 'zzz')).toEqual([]);
  });
});
