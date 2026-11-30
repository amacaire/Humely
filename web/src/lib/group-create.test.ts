import { describe, expect, it } from 'vitest';
import { addToSelection, chooseDepartment, formProblems, initialsOf, isScoped, MAX_NEW_GROUP_MEMBERS, recapSentence, removeFromSelection, scopeSentence, sortPeople, toggleInSelection, type GroupDepartment } from './group-create';

describe('selection', () => {
  it('never holds anybody twice and counts only the people really added', () => {
    const base = new Set(['a']);
    const { next, added } = addToSelection(base, ['a', 'b', 'b', 'c']);
    expect([...next]).toEqual(['a', 'b', 'c']);
    expect(added).toBe(2);
    expect([...base]).toEqual(['a']); // the previous selection is left alone
  });
  it('leaves out the people who already belong to the group being filled', () => {
    expect(addToSelection(new Set(), ['a', 'b', 'c'], new Set(['b'])).next.has('b')).toBe(false);
  });
  it('removes only what was there, and toggles', () => {
    const { next, removed } = removeFromSelection(new Set(['a', 'b']), ['b', 'zzz']);
    expect([...next]).toEqual(['a']);
    expect(removed).toBe(1);
    expect([...toggleInSelection(new Set(['a']), 'a')]).toEqual([]);
    expect([...toggleInSelection(new Set(['a']), 'b')]).toEqual(['a', 'b']);
  });
});

describe('names', () => {
  it('makes initials and sorts by last then first name, accent-blind', () => {
    expect(initialsOf({ firstName: 'élodie', lastName: 'martin' })).toBe('ÉM');
    expect(initialsOf({ firstName: '', lastName: '' })).toBe('·');
    expect(sortPeople([{ firstName: 'Zoé', lastName: 'Martin' }, { firstName: 'Alice', lastName: 'Martin' }, { firstName: 'Bob', lastName: 'Éluard' }]).map((p) => p.firstName)).toEqual(['Bob', 'Alice', 'Zoé']);
  });
});

describe('what the list is of', () => {
  it('says how many and what narrows it', () => {
    expect(scopeSentence(1507, { search: '', unassigned: false, department: '' })).toBe('1\u202f507 personnes');
    expect(scopeSentence(1, { search: ' ma ', unassigned: true, department: 'Finance' })).toBe('1 personne · recherche « ma » · sans groupe · département Finance');
    expect(isScoped({ search: ' ', unassigned: false, department: '' })).toBe(false);
    expect(isScoped({ search: '', unassigned: true, department: '' })).toBe(true);
  });
});

describe('automatic group department', () => {
  const known: GroupDepartment[] = [{ department: 'Finance', count: 12, group: null }, { department: 'Support', count: 4, group: { id: 'g', name: 'Support (auto)' } }];
  it('tells a free, a taken, a new and an empty choice', () => {
    expect(chooseDepartment('finance', known)).toEqual({ kind: 'free', department: 'Finance', count: 12 });
    expect(chooseDepartment(' SUPPORT ', known)).toEqual({ kind: 'taken', department: 'Support', groupName: 'Support (auto)' });
    expect(chooseDepartment('Logistique', known)).toEqual({ kind: 'new', department: 'Logistique' });
    expect(chooseDepartment('  ', known)).toEqual({ kind: 'empty' });
  });
  it('refuses a name-less group, an empty or taken department, and too many members', () => {
    expect(formProblems({ name: ' ', mode: 'manual', department: '', members: 3 }, known)).toEqual({ name: true, department: null, tooMany: false });
    expect(formProblems({ name: 'A', mode: 'department', department: '', members: 0 }, known).department).toBe('empty');
    expect(formProblems({ name: 'A', mode: 'department', department: 'support', members: 0 }, known).department).toBe('taken');
    expect(formProblems({ name: 'A', mode: 'manual', department: '', members: MAX_NEW_GROUP_MEMBERS + 1 }, known).tooMany).toBe(true);
    expect(formProblems({ name: 'A', mode: 'manual', department: '', members: MAX_NEW_GROUP_MEMBERS }, known).tooMany).toBe(false);
  });
  it('recaps the group in a line', () => {
    expect(recapSentence({ name: 'Finance', mode: 'manual', department: '', members: 12 }, known)).toBe('Finance · Sélection manuelle · 12 membres');
    expect(recapSentence({ name: '', mode: 'manual', department: '', members: 0 }, known)).toBe('Sans nom · Sélection manuelle · aucun membre pour l’instant');
    expect(recapSentence({ name: 'Compta', mode: 'department', department: 'finance', members: 0 }, known)).toBe('Compta · Suit le département Finance · 12 personnes aujourd’hui');
  });
});
