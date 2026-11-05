import { departmentKey, normalizeDepartment, planDepartmentMemberships, summarizeDepartments } from './department-rules';

describe('normalizeDepartment', () => {
  it('trims, collapses spaces and turns empty into null', () => {
    expect(normalizeDepartment('  Finance   et  Compta ')).toBe('Finance et Compta');
    expect(normalizeDepartment('   ')).toBeNull();
    expect(normalizeDepartment(null)).toBeNull();
    expect(normalizeDepartment(42)).toBeNull();
  });
  it('compares departments without regard to case', () => {
    expect(departmentKey('FINANCE')).toBe(departmentKey(' finance '));
  });
});

describe('planDepartmentMemberships', () => {
  const people = [
    { id: 'p1', department: 'Finance' },
    { id: 'p2', department: 'finance ' },
    { id: 'p3', department: 'RH' },
    { id: 'p4', department: null },
  ];
  const ruleGroups = [{ id: 'gFin', departmentRule: 'FINANCE' }, { id: 'gRh', departmentRule: 'RH' }];

  it('fills each automatic group with exactly its department, whatever the case', () => {
    const plan = planDepartmentMemberships(people, ruleGroups, []);
    expect(plan.add).toEqual(expect.arrayContaining([{ employeeId: 'p1', groupId: 'gFin' }, { employeeId: 'p2', groupId: 'gFin' }, { employeeId: 'p3', groupId: 'gRh' }]));
    expect(plan.add).toHaveLength(3);
    expect(plan.remove).toEqual([]);
  });

  it('moves someone whose department changed, and removes someone who has none anymore', () => {
    const current = [{ employeeId: 'p1', groupId: 'gFin' }, { employeeId: 'p2', groupId: 'gFin' }, { employeeId: 'p3', groupId: 'gFin' }, { employeeId: 'p4', groupId: 'gRh' }];
    const plan = planDepartmentMemberships(people, ruleGroups, current);
    expect(plan.add).toEqual([{ employeeId: 'p3', groupId: 'gRh' }]);
    expect(plan.remove).toEqual(expect.arrayContaining([{ employeeId: 'p3', groupId: 'gFin' }, { employeeId: 'p4', groupId: 'gRh' }]));
    expect(plan.remove).toHaveLength(2);
  });

  it('never touches hand-managed groups', () => {
    const plan = planDepartmentMemberships(people, ruleGroups, [{ employeeId: 'p4', groupId: 'manual' }]);
    expect(plan.remove).toEqual([]);
  });

  it('is a no-op once in place', () => {
    const first = planDepartmentMemberships(people, ruleGroups, []);
    expect(planDepartmentMemberships(people, ruleGroups, first.add)).toEqual({ add: [], remove: [] });
  });
});

describe('summarizeDepartments', () => {
  it('merges spellings, keeps the most frequent one, sorts by size', () => {
    expect(summarizeDepartments(['Finance', 'finance', 'Finance', 'RH', null, '  '])).toEqual([{ department: 'Finance', count: 3 }, { department: 'RH', count: 1 }]);
  });
});
