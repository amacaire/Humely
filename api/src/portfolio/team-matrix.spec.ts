import { buildTeam, matrixColumns, type TeamRow } from './team-matrix';

const row = (userId: string, name: string, organizationId: string, role: TeamRow['role'], customRoleName: string | null = null): TeamRow => ({ userId, name, email: `${userId}@example.com`, organizationId, role, customRoleName });
const rows: TeamRow[] = [
  row('u1', 'Zoé', 'a', 'OWNER'), row('u1', 'Zoé', 'b', 'ADMIN'), row('u1', 'Zoé', 'c', 'ANALYST'),
  row('u2', 'Élodie', 'a', 'ADMIN'), row('u2', 'Élodie', 'c', 'ANALYST', 'Lecture seule'),
  row('u3', 'Bob', 'b', 'ANALYST'),
];

describe('team matrix', () => {
  it('lists each person once, the caller first, then alphabetical (accents aside)', () => {
    const { people, total } = buildTeam(rows, { columnIds: ['a', 'b', 'c'], youId: 'u1' });
    expect(total).toBe(3);
    expect(people.map((p) => p.userId)).toEqual(['u1', 'u3', 'u2']);
    expect(people[0].isYou).toBe(true);
  });

  it('counts the roles over every client the caller sees, not only the displayed columns', () => {
    const { people } = buildTeam(rows, { columnIds: ['a'], youId: 'x' });
    const zoe = people.find((p) => p.userId === 'u1')!;
    expect(zoe.counts).toEqual({ total: 3, OWNER: 1, ADMIN: 1, ANALYST: 1 });
    expect(Object.keys(zoe.cells)).toEqual(['a']);
  });

  it('gives the role of each person in each displayed column, with a custom role name', () => {
    const { people } = buildTeam(rows, { columnIds: ['a', 'c'], youId: 'x' });
    const elodie = people.find((p) => p.userId === 'u2')!;
    expect(elodie.cells).toEqual({ a: { role: 'ADMIN', customRoleName: null }, c: { role: 'ANALYST', customRoleName: 'Lecture seule' } });
    expect(people.find((p) => p.userId === 'u3')!.cells).toEqual({});
  });

  it('searches by name or e-mail, ignoring case and accents', () => {
    expect(buildTeam(rows, { columnIds: [], search: 'elodie', youId: 'x' }).people.map((p) => p.userId)).toEqual(['u2']);
    expect(buildTeam(rows, { columnIds: [], search: 'U3@EXAMPLE', youId: 'x' }).people.map((p) => p.userId)).toEqual(['u3']);
    expect(buildTeam(rows, { columnIds: [], search: 'nobody', youId: 'x' }).total).toBe(0);
  });

  it('pages, and clamps an out-of-range page', () => {
    const many: TeamRow[] = Array.from({ length: 30 }, (_, i) => row(`p${String(i).padStart(2, '0')}`, `Personne ${String(i).padStart(2, '0')}`, 'a', 'ANALYST'));
    const second = buildTeam(many, { columnIds: ['a'], page: 2, pageSize: 25, youId: 'x' });
    expect(second.people).toHaveLength(5);
    expect(second.pages).toBe(2);
    expect(buildTeam(many, { columnIds: ['a'], page: 99, pageSize: 25, youId: 'x' }).page).toBe(2);
    expect(buildTeam([], { columnIds: [], youId: 'x' })).toEqual({ people: [], page: 1, pages: 1, total: 0 });
  });

  it('chooses the matrix columns: those asked for, else the first ones, capped', () => {
    const clients = Array.from({ length: 20 }, (_, i) => ({ id: `c${i}` }));
    expect(matrixColumns(clients, null).columns).toHaveLength(12);
    expect(matrixColumns(clients, null).truncated).toBe(true);
    expect(matrixColumns(clients, ['c3', 'zzz', 'c1']).columns.map((c) => c.id)).toEqual(['c1', 'c3']);
    expect(matrixColumns(clients.slice(0, 3), null).truncated).toBe(false);
  });
});
