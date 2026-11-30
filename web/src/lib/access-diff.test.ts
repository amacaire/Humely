import { describe, expect, it } from 'vitest';
import type { PermissionCategory } from './access';
import { compareRoles, describeAccessChange, moduleChanges, newlySensitive, scopeWord } from './access-diff';

const catalog: PermissionCategory[] = [
  { key: 'campaigns', icon: '', label: 'Campagnes', permissions: [{ key: 'campaigns.view', label: 'Voir' }, { key: 'campaigns.create', label: 'Créer' }, { key: 'campaigns.edit', label: 'Modifier' }] },
  { key: 'reports', icon: '', label: 'Rapports', permissions: [{ key: 'reports.view', label: 'Voir' }, { key: 'reports.export', label: 'Exporter' }, { key: 'reports.individual.view', label: 'Données individuelles' }] },
  { key: 'organization', icon: '', label: 'Organisation', permissions: [{ key: 'organization.settings.manage', label: 'Gérer' }] },
];
const set = (...keys: string[]) => new Set(keys);

describe('moduleChanges', () => {
  it('lists only the modules that move, with their levels', () => {
    const changes = moduleChanges(catalog, set('campaigns.view'), set('campaigns.view', 'campaigns.create', 'campaigns.edit'));
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ key: 'campaigns', from: 'view', to: 'manage', added: 2, removed: 0 });
  });
  it('says nothing when nothing changes', () => expect(moduleChanges(catalog, set('reports.view'), set('reports.view'))).toEqual([]));
});

describe('describeAccessChange', () => {
  const base = { roleLabel: 'Analyste', permissions: set('campaigns.view'), scope: null as string[] | null };
  it('words a change of role, of reach and of rights, in that order', () => {
    const lines = describeAccessChange(base, { roleLabel: 'Administrateur', permissions: set('campaigns.view', 'campaigns.create', 'campaigns.edit', 'organization.settings.manage'), scope: ['g1'] }, catalog, (id) => ({ g1: 'Finance' } as Record<string, string>)[id]);
    expect(lines[0]).toBe('Rôle : Analyste → Administrateur');
    expect(lines[1]).toBe('Employés accessibles : Tous les employés → Finance');
    expect(lines.some((l) => l.startsWith('Organisation : Aucun → Gérer'))).toBe(true);
  });
  it('is empty for an unchanged access', () => expect(describeAccessChange(base, { ...base, permissions: set('campaigns.view') }, catalog)).toEqual([]));
  it('counts added and removed rights inside a level that does not change name', () => {
    const lines = describeAccessChange({ ...base, permissions: set('reports.view', 'reports.individual.view') }, { ...base, permissions: set('reports.view', 'reports.export') }, catalog);
    expect(lines[0]).toContain('Rapports');
    expect(lines[0]).toContain('1 droit ajouté');
    expect(lines[0]).toContain('1 droit retiré');
  });
});

describe('scopeWord', () => {
  it('says everyone, nobody, or the named groups', () => {
    expect(scopeWord(null)).toBe('Tous les employés');
    expect(scopeWord([])).toBe('Aucun employé');
    expect(scopeWord(['a', 'b'], (id) => id.toUpperCase())).toBe('A, B');
    expect(scopeWord(['a', 'b', 'c'], (id) => id)).toBe('3 groupes');
  });
});

describe('newlySensitive', () => {
  it('warns only about what is new, from the meaning of the keys', () => {
    const lines = newlySensitive(set('users.view'), set('users.view', 'users.edit', 'reports.individual.view', 'administration.roles.manage'));
    expect(lines).toHaveLength(3);
    expect(newlySensitive(set('users.edit'), set('users.edit'))).toEqual([]);
  });
});

describe('compareRoles', () => {
  it('gives one level per role and module', () => {
    const rows = compareRoles(catalog, [{ id: 'a', label: 'A', permissions: set('campaigns.view') }, { id: 'b', label: 'B', permissions: set('campaigns.view', 'campaigns.create', 'campaigns.edit') }]);
    expect(rows[0].levels).toEqual(['view', 'manage']);
    expect(rows[2].levels).toEqual(['none', 'none']);
  });
});
