// Pure (Jest-testable): the "people × clients" view of a cabinet's team. The service reads the memberships of the organisations where the
// caller may see the team (users.view there); this module groups them by person, searches and pages. A person appears once, however many
// clients they work for, with their role in each.

import type { Role } from './portfolio-rules';

export type TeamRow = { userId: string; name: string; email: string; organizationId: string; role: Role; customRoleName: string | null };
export type TeamCell = { role: Role; customRoleName: string | null };
export type TeamPerson = {
  userId: string;
  name: string;
  email: string;
  isYou: boolean;
  /** How many clients, and how many of them at each role (over ALL the clients the caller sees, not only the displayed columns). */
  counts: { total: number; OWNER: number; ADMIN: number; ANALYST: number };
  /** The role of this person in each DISPLAYED column (a client absent from the object: they have no access). */
  cells: Record<string, TeamCell>;
};

export const TEAM_PAGE_SIZE = 25;
/** Columns of the matrix: wider than this is no longer a matrix anyone can read, so the caller narrows it with a search. */
export const MAX_MATRIX_COLUMNS = 12;

const norm = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function buildTeam(
  rows: TeamRow[],
  options: { columnIds: string[]; search?: string; page?: number; pageSize?: number; youId: string },
): { people: TeamPerson[]; page: number; pages: number; total: number } {
  const columns = new Set(options.columnIds);
  const byUser = new Map<string, TeamPerson>();
  for (const row of rows) {
    let person = byUser.get(row.userId);
    if (!person) {
      person = { userId: row.userId, name: row.name, email: row.email, isYou: row.userId === options.youId, counts: { total: 0, OWNER: 0, ADMIN: 0, ANALYST: 0 }, cells: {} };
      byUser.set(row.userId, person);
    }
    person.counts.total += 1;
    person.counts[row.role] += 1;
    if (columns.has(row.organizationId)) person.cells[row.organizationId] = { role: row.role, customRoleName: row.customRoleName };
  }
  const query = norm((options.search ?? '').trim());
  const people = [...byUser.values()]
    .filter((p) => !query || norm(p.name).includes(query) || norm(p.email).includes(query))
    // The caller first (they see where they stand), then alphabetical.
    .sort((a, b) => Number(b.isYou) - Number(a.isYou) || a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }) || a.email.localeCompare(b.email));
  const pageSize = Math.max(1, options.pageSize ?? TEAM_PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(people.length / pageSize));
  const page = Math.min(Math.max(1, options.page ?? 1), pages);
  return { people: people.slice((page - 1) * pageSize, page * pageSize), page, pages, total: people.length };
}

/** The columns to show: the clients named, else the first `max` of the list, in the order given. `truncated`: more clients exist than columns. */
export function matrixColumns<T extends { id: string }>(clients: T[], requestedIds: string[] | null, max: number = MAX_MATRIX_COLUMNS): { columns: T[]; truncated: boolean } {
  if (requestedIds && requestedIds.length > 0) {
    const wanted = new Set(requestedIds);
    const picked = clients.filter((c) => wanted.has(c.id));
    return { columns: picked.slice(0, max), truncated: picked.length > max };
  }
  return { columns: clients.slice(0, max), truncated: clients.length > max };
}
