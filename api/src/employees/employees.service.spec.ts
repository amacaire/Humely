import { EmployeesService } from './employees.service';

describe('EmployeesService', () => {
  it('rejects duplicate email within the same organization', () => {
    const service = new EmployeesService({ enabled: false } as never);

    service.createEmployee({
      email: 'alice@example.com',
      firstName: 'Alice',
      lastName: 'Martin',
      organizationId: 'org-1',
      groupIds: [],
    });

    expect(() =>
      service.createEmployee({
        email: 'alice@example.com',
        firstName: 'Alice',
        lastName: 'Martin',
        organizationId: 'org-1',
        groupIds: [],
      }),
    ).toThrow('existe déjà');
  });
});
