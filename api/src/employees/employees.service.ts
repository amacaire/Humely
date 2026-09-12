import { and, eq } from 'drizzle-orm';
import type { DatabaseService } from '../db/database.service';
import { employees } from '../db/schema';

export type EmployeeCreateInput = {
  organizationId: string;
  email: string;
  firstName: string;
  lastName: string;
  groupIds: string[];
};

export class EmployeesService {
  private readonly store = new Map<string, EmployeeCreateInput>();

  constructor(private readonly database: DatabaseService) {}

  createEmployee(input: EmployeeCreateInput) {
    const key = `${input.organizationId}:${input.email.toLowerCase()}`;

    if (this.store.has(key)) {
      throw new Error('Cet employé existe déjà dans votre organisation.');
    }

    this.store.set(key, input);

    return {
      id: `emp-${this.store.size}`,
      email: input.email,
      firstName: input.firstName,
      lastName: input.lastName,
      status: 'ACTIVE',
    };
  }

  async listPersisted(organizationId: string) {
    if (!this.database.enabled) {
      return Array.from(this.store.entries())
        .filter(([key]) => key.startsWith(`${organizationId}:`))
        .map(([key, input], index) => ({
          id: `emp-${index + 1}`,
          ...input,
          status: 'ACTIVE',
          key,
        }));
    }

    return this.database.client
      .select()
      .from(employees)
      .where(eq(employees.organizationId, organizationId));
  }

  async createPersisted(input: EmployeeCreateInput) {
    if (!this.database.enabled) {
      return this.createEmployee(input);
    }

    const existing = await this.database.client
      .select({ id: employees.id })
      .from(employees)
      .where(and(
        eq(employees.organizationId, input.organizationId),
        eq(employees.email, input.email.toLowerCase()),
      ));

    if (existing.length > 0) {
      throw new Error('Cet employé existe déjà dans votre organisation.');
    }

    const [created] = await this.database.client
      .insert(employees)
      .values({
        organizationId: input.organizationId,
        email: input.email.toLowerCase(),
        firstName: input.firstName,
        lastName: input.lastName,
        groupIds: JSON.stringify(input.groupIds),
      })
      .returning();

    return created;
  }
}
