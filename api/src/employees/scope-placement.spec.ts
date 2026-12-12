import { placeInScope, placementRefusal, type PlacementScope } from './scope-placement';

const one: PlacementScope = { manual: [{ id: 'g1', name: 'Équipe A' }], automatic: [] };
const two: PlacementScope = { manual: [{ id: 'g1', name: 'Équipe A' }, { id: 'g2', name: 'Équipe B' }], automatic: [] };
const auto: PlacementScope = { manual: [], automatic: [{ id: 'd1', name: 'Ventes', departmentRule: 'Ventes' }] };

describe('placeInScope (decision of 2026-12-11)', () => {
  it('keeps the chosen groups when one of them is the member’s', () => {
    expect(placeInScope({ groupIds: ['g2', 'other'], department: null }, two)).toEqual({ ok: true, groupIds: ['g2', 'other'], added: null });
  });

  it('puts the person in the member’s only group when none was chosen, and says which', () => {
    expect(placeInScope({ groupIds: [], department: null }, one)).toEqual({ ok: true, groupIds: ['g1'], added: { id: 'g1', name: 'Équipe A' } });
    expect(placeInScope({ groupIds: ['other'], department: null }, one)).toEqual({ ok: true, groupIds: ['other', 'g1'], added: { id: 'g1', name: 'Équipe A' } });
  });

  it('refuses when the member has several groups and none was chosen, listing them', () => {
    const placement = placeInScope({ groupIds: ['other'], department: null }, two);
    expect(placement).toEqual({ ok: false, choices: ['Équipe A', 'Équipe B'] });
    expect(placementRefusal(['Équipe A', 'Équipe B'])).toMatch(/Équipe A, Équipe B/);
  });

  it('a department that fills one of the member’s automatic groups is enough, whatever its case', () => {
    expect(placeInScope({ groupIds: [], department: 'VENTES' }, auto)).toEqual({ ok: true, groupIds: [], added: null });
    expect(placeInScope({ groupIds: [], department: 'Compta' }, auto)).toEqual({ ok: false, choices: ['Ventes (département « Ventes »)'] });
  });

  it('a scope without any group adds nobody', () => {
    expect(placeInScope({ groupIds: ['x'], department: 'Ventes' }, { manual: [], automatic: [] })).toEqual({ ok: false, choices: [] });
    expect(placementRefusal([])).toMatch(/aucun groupe/);
  });
});
