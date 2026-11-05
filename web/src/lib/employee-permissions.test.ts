import { describe, expect, it } from 'vitest';
import { canActOnSelection, employeeAbilities } from './employee-permissions';

const withKeys = (...keys: string[]) => (permission: string) => keys.includes(permission);

describe('employeeAbilities', () => {
  it('follows the permissions, not the role: a custom "Support RH" role with the employee keys can manage', () => {
    const a = employeeAbilities(withKeys('employees.view', 'employees.create', 'employees.edit'));
    expect(a).toMatchObject({ create: true, edit: true, remove: false, export: false });
    expect(canActOnSelection(a)).toBe(true);
  });

  it('an administrator whose employees.delete was removed gets no delete action', () => {
    const a = employeeAbilities(withKeys('employees.view', 'employees.create', 'employees.edit', 'employees.export', 'groups.view', 'groups.create'));
    expect(a.remove).toBe(false);
    expect(a.edit && a.export && a.createGroup).toBe(true);
  });

  it('read-only access offers no action and nothing to select', () => {
    const a = employeeAbilities(withKeys('employees.view'));
    expect(Object.values(a).every((v) => v === false)).toBe(true);
    expect(canActOnSelection(a)).toBe(false);
  });
});
