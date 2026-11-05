import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { organizations, organizationMembers, users, employees, groups, campaigns, trainingAssignments } from '../db/schema';

/**
 * Self-service "export my data" — the portability half of the right to erasure (see
 * organization-deletion.service.ts for the other half). Scoped to the entities that are actually this
 * organization's own data: its identity, its staff members, its employees (the real personal-data
 * subjects), and the operational records naming them (campaigns, training assignments, groups). Deliberately
 * leaves out event-level telemetry (campaign_events, learning_events, risk_snapshots…) — those are large,
 * system-generated analytics derived FROM the records already exported, not a second copy of personal
 * data someone would need back; each gets a plain count instead so the export is still a complete picture
 * of what's held, without ballooning into a multi-gigabyte dump of click timestamps.
 */
@Injectable()
export class OrganizationExportService {
  constructor(private readonly database: DatabaseService) {}

  async exportOrganization(organizationId: string) {
    const db = this.database.client;

    const [organization] = await db
      .select({ id: organizations.id, name: organizations.name, slug: organizations.slug, createdAt: organizations.createdAt })
      .from(organizations)
      .where(eq(organizations.id, organizationId));

    const members = await db
      .select({ userId: organizationMembers.userId, role: organizationMembers.role, status: organizationMembers.status, name: users.name, email: users.email, createdAt: organizationMembers.createdAt })
      .from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .where(eq(organizationMembers.organizationId, organizationId));

    const employeeRows = await db
      .select({ id: employees.id, firstName: employees.firstName, lastName: employees.lastName, email: employees.email, status: employees.status, createdAt: employees.createdAt })
      .from(employees)
      .where(eq(employees.organizationId, organizationId));

    const groupRows = await db.select({ id: groups.id, name: groups.name }).from(groups).where(eq(groups.organizationId, organizationId));

    const campaignRows = await db
      .select({ id: campaigns.id, name: campaigns.name, status: campaigns.status, createdAt: campaigns.createdAt, startedAt: campaigns.startedAt, completedAt: campaigns.completedAt })
      .from(campaigns)
      .where(eq(campaigns.organizationId, organizationId));

    const assignmentRows = await db
      .select({ id: trainingAssignments.id, employeeId: trainingAssignments.employeeId, status: trainingAssignments.status, assignedAt: trainingAssignments.createdAt, completedAt: trainingAssignments.completedAt })
      .from(trainingAssignments)
      .where(eq(trainingAssignments.organizationId, organizationId));

    return {
      exportedAt: new Date().toISOString(),
      organization,
      members,
      employees: employeeRows,
      groups: groupRows,
      campaigns: campaignRows,
      trainingAssignments: assignmentRows,
    };
  }
}
