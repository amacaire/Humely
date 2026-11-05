/** Pure rules of the automatic department groups — kept apart from the Nest services so Jest can load them. */

export const MAX_DEPARTMENT_LENGTH = 255;

/** A department as stored: trimmed, inner spaces collapsed, empty → null. "  Finance   et  Compta " → "Finance et Compta". */
export function normalizeDepartment(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim().replace(/\s+/g, ' ');
  return clean ? clean.slice(0, MAX_DEPARTMENT_LENGTH) : null;
}

/** Departments are compared without regard to case: "Finance" and "FINANCE" are the same department. */
export const departmentKey = (value: string | null | undefined) => normalizeDepartment(value)?.toLocaleLowerCase('fr-FR') ?? null;

type Membership = { employeeId: string; groupId: string };

/**
 * What to add to / remove from employee_groups so that every automatic group holds exactly the people of its department —
 * archived people included (they come back with their groups when restored; campaigns never target them anyway).
 * Hand-managed groups never appear in `ruleGroups`, so their memberships are never touched.
 */
export function planDepartmentMemberships(
  people: Array<{ id: string; department: string | null }>,
  ruleGroups: Array<{ id: string; departmentRule: string }>,
  current: Membership[],
): { add: Membership[]; remove: Membership[] } {
  const groupsByKey = new Map<string, string[]>();
  for (const group of ruleGroups) {
    const key = departmentKey(group.departmentRule);
    if (key) groupsByKey.set(key, [...(groupsByKey.get(key) ?? []), group.id]);
  }
  const wanted = new Set<string>();
  for (const person of people) {
    const key = departmentKey(person.department);
    for (const groupId of (key && groupsByKey.get(key)) || []) wanted.add(`${person.id}|${groupId}`);
  }
  const ruleIds = new Set(ruleGroups.map((g) => g.id));
  const existing = new Set(current.filter((m) => ruleIds.has(m.groupId)).map((m) => `${m.employeeId}|${m.groupId}`));
  const toPair = (key: string) => { const [employeeId, groupId] = key.split('|'); return { employeeId, groupId }; };
  return {
    add: [...wanted].filter((key) => !existing.has(key)).map(toPair),
    remove: [...existing].filter((key) => !wanted.has(key)).map(toPair),
  };
}

/** Departments present in the organisation, merged without regard to case (the most frequent spelling is shown), most people first. */
export function summarizeDepartments(values: Array<string | null>): Array<{ department: string; count: number }> {
  const byKey = new Map<string, { spellings: Map<string, number>; count: number }>();
  for (const raw of values) {
    const department = normalizeDepartment(raw);
    const key = departmentKey(department);
    if (!department || !key) continue;
    const entry = byKey.get(key) ?? { spellings: new Map(), count: 0 };
    entry.count += 1;
    entry.spellings.set(department, (entry.spellings.get(department) ?? 0) + 1);
    byKey.set(key, entry);
  }
  return [...byKey.values()]
    .map((entry) => ({ department: [...entry.spellings.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0], count: entry.count }))
    .sort((a, b) => b.count - a.count || a.department.localeCompare(b.department, 'fr'));
}
