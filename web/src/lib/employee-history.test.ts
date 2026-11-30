import { describe, expect, it } from 'vitest';
import { describeActor, describeEvent, eventKind, groupEventsByDay, type HistoryEvent } from './employee-history';

const base: HistoryEvent = { id: 'e', action: 'UPDATED', source: 'USER', actor: { email: 'marie@acme.fr', name: 'Marie Dupont' }, changes: {}, createdAt: '2026-10-20T10:00:00Z' };

describe('describeEvent', () => {
  it('shows each change as before → after, in a stable order, statuses in words', () => {
    const d = describeEvent({ ...base, changes: { fields: { status: { from: 'ACTIVE', to: 'INACTIVE' }, department: { from: null, to: 'Finance' } } } });
    expect(d.title).toBe('Fiche modifiée');
    expect(d.lines).toEqual(['Département : — → Finance', 'Statut : Actif → Inactif']);
    expect(d.by).toBe('Marie Dupont');
  });
  it('lists the values set at creation, without arrows', () => {
    expect(describeEvent({ ...base, action: 'CREATED', changes: { fields: { firstName: { from: null, to: 'Ana' }, email: { from: null, to: 'ana@acme.fr' } } } }).lines).toEqual(['Prénom : Ana', 'Adresse e-mail : ana@acme.fr']);
  });
  it("names the groups gained and lost, and says why when it was not someone's choice", () => {
    const d = describeEvent({ ...base, action: 'GROUPS_CHANGED', source: 'AUTOMATIC', actor: null, changes: { groupsAdded: [{ id: 'g', name: 'Finance' }], groupsRemoved: [{ id: 'h', name: 'RH' }], reason: 'DEPARTMENT_RULE' } });
    expect(d.lines).toEqual(['Ajouté au groupe « Finance »', 'Retiré du groupe « RH »']);
    expect(d.reason).toBe('Selon son département (groupe automatique)');
    expect(d.by).toBe('Automatique');
  });
});

describe('describeActor', () => {
  it('names the source when no person acted, and falls back to the address', () => {
    expect(describeActor({ source: 'DIRECTORY', actor: null })).toBe('Microsoft Entra (synchronisation)');
    expect(describeActor({ source: 'IMPORT', actor: { email: 'a@b.fr', name: null } })).toBe('Import CSV par a@b.fr');
    expect(describeActor({ source: 'USER', actor: { email: 'a@b.fr', name: null } })).toBe('a@b.fr');
  });
});

describe('groupEventsByDay / eventKind', () => {
  const ev = (id: string, createdAt: string, action = 'UPDATED') => ({ id, action, source: 'USER', actor: null, changes: {}, createdAt });
  it('gathers the events by calendar day and names today and yesterday', () => {
    const now = new Date(2026, 10, 27, 12);
    const groups = groupEventsByDay([ev('a', new Date(2026, 10, 27, 9).toISOString()), ev('b', new Date(2026, 10, 27, 8).toISOString()), ev('c', new Date(2026, 10, 26, 22).toISOString()), ev('d', new Date(2026, 9, 3, 10).toISOString())], now);
    expect(groups.map((g) => [g.when, g.events.map((e) => e.id)])).toEqual([['today', ['a', 'b']], ['yesterday', ['c']], [null, ['d']]]);
  });
  it('maps an action to its family', () => {
    expect(['GROUPS_CHANGED', 'STATUS_CHANGED', 'ARCHIVED', 'RESTORED', 'LINKED_TO_DIRECTORY', 'UPDATED', 'CREATED'].map(eventKind)).toEqual(['groups', 'presence', 'presence', 'presence', 'directory', 'record', 'record']);
  });
});
