import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import {
  campaignRecipients,
  campaigns,
  employeeGroups,
  employees,
  groups,
  importJobs,
  trainingAssignments,
  trainingModules,
} from '../db/schema';
import { parseCsv } from '../common/csv';

export type EmployeeCreateInput = {
  organizationId: string;
  email: string;
  firstName: string;
  lastName: string;
  groupIds?: string[];
};

const MAX_IMPORT_ROWS = 2000;

@Injectable()
export class EmployeesService {
  constructor(private readonly database: DatabaseService) {}

  async list(organizationId: string) {
    const rows = await this.database.client
      .select()
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt)))
      .orderBy(employees.createdAt);

    return this.attachGroups(organizationId, rows);
  }

  async get(organizationId: string, id: string) {
    const [employee] = await this.database.client
      .select()
      .from(employees)
      .where(and(eq(employees.id, id), eq(employees.organizationId, organizationId), isNull(employees.deletedAt)));

    if (!employee) {
      throw new NotFoundException('Employé introuvable.');
    }

    const [withGroups] = await this.attachGroups(organizationId, [employee]);
    return withGroups;
  }

  async getHistory(organizationId: string, id: string) {
    await this.get(organizationId, id);

    const campaignHistory = await this.database.client
      .select({
        campaignId: campaigns.id,
        campaignName: campaigns.name,
        status: campaignRecipients.status,
        sentAt: campaignRecipients.sentAt,
      })
      .from(campaignRecipients)
      .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
      .where(and(eq(campaignRecipients.employeeId, id), eq(campaigns.organizationId, organizationId)))
      .orderBy(desc(campaigns.createdAt));

    const trainingHistory = await this.database.client
      .select({
        trainingId: trainingModules.id,
        title: trainingModules.title,
        status: trainingAssignments.status,
        score: trainingAssignments.score,
        completedAt: trainingAssignments.completedAt,
      })
      .from(trainingAssignments)
      .innerJoin(trainingModules, eq(trainingModules.id, trainingAssignments.trainingId))
      .where(and(eq(trainingAssignments.employeeId, id), eq(trainingAssignments.organizationId, organizationId)))
      .orderBy(desc(trainingAssignments.createdAt));

    return { campaigns: campaignHistory, trainings: trainingHistory };
  }

  async create(input: EmployeeCreateInput) {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await this.findActiveByEmail(input.organizationId, normalizedEmail);

    if (existing) {
      throw new ConflictException('Cet employé existe déjà dans votre organisation.');
    }

    const [created] = await this.database.client
      .insert(employees)
      .values({
        organizationId: input.organizationId,
        email: normalizedEmail,
        firstName: input.firstName,
        lastName: input.lastName,
      })
      .returning();

    if (input.groupIds && input.groupIds.length > 0) {
      await this.setGroups(created.id, input.groupIds);
    }

    const [withGroups] = await this.attachGroups(input.organizationId, [created]);
    return withGroups;
  }

  async update(
    organizationId: string,
    id: string,
    input: { firstName?: string; lastName?: string; status?: 'ACTIVE' | 'INACTIVE'; groupIds?: string[] },
  ) {
    await this.get(organizationId, id);

    const updates: Partial<typeof employees.$inferInsert> = {};
    if (input.firstName !== undefined) updates.firstName = input.firstName;
    if (input.lastName !== undefined) updates.lastName = input.lastName;
    if (input.status !== undefined) updates.status = input.status;

    if (Object.keys(updates).length > 0) {
      await this.database.client.update(employees).set(updates).where(eq(employees.id, id));
    }

    if (input.groupIds !== undefined) {
      await this.setGroups(id, input.groupIds);
    }

    return this.get(organizationId, id);
  }

  async softDelete(organizationId: string, id: string) {
    await this.get(organizationId, id);
    await this.database.client
      .update(employees)
      .set({ deletedAt: new Date(), status: 'INACTIVE' })
      .where(and(eq(employees.id, id), eq(employees.organizationId, organizationId)));
    return { id, deleted: true };
  }

  /** GDPR data export (data portability): the employee record plus everything the org holds about them. */
  async exportData(organizationId: string, id: string) {
    const employee = await this.get(organizationId, id);
    const history = await this.getHistory(organizationId, id);
    return { employee, ...history, exportedAt: new Date().toISOString() };
  }

  /** GDPR right to erasure: personal identifiers are scrubbed but the row is kept so campaign/training
   * aggregates for the organization stay accurate — a hard delete would corrupt historical metrics. */
  async eraseData(organizationId: string, id: string) {
    const [existing] = await this.database.client
      .select({ id: employees.id })
      .from(employees)
      .where(and(eq(employees.id, id), eq(employees.organizationId, organizationId)));
    if (!existing) {
      throw new NotFoundException('Employé introuvable.');
    }
    const anonymizedEmail = `erased-${id}@deleted.invalid`;

    await this.database.client
      .update(employees)
      .set({ email: anonymizedEmail, firstName: 'Anonymisé', lastName: '', status: 'INACTIVE', deletedAt: new Date() })
      .where(and(eq(employees.id, id), eq(employees.organizationId, organizationId)));
    await this.database.client.delete(employeeGroups).where(eq(employeeGroups.employeeId, id));

    return { id, erased: true };
  }

  async listActiveByIds(organizationId: string, ids: string[]) {
    if (ids.length === 0) return [];
    return this.database.client
      .select()
      .from(employees)
      .where(
        and(
          eq(employees.organizationId, organizationId),
          isNull(employees.deletedAt),
          inArray(employees.id, ids),
        ),
      );
  }

  async listActiveByGroups(organizationId: string, groupIds: string[]) {
    if (groupIds.length === 0) return [];
    const rows = await this.database.client
      .select({ employee: employees })
      .from(employeeGroups)
      .innerJoin(employees, eq(employees.id, employeeGroups.employeeId))
      .where(
        and(
          inArray(employeeGroups.groupId, groupIds),
          eq(employees.organizationId, organizationId),
          isNull(employees.deletedAt),
        ),
      );
    return rows.map((row) => row.employee);
  }

  async listAllActive(organizationId: string) {
    return this.database.client
      .select()
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt)));
  }

  async importCsv(organizationId: string, createdBy: string, csvText: string) {
    const rows = parseCsv(csvText);
    if (rows.length === 0) {
      throw new ConflictException('Le fichier CSV est vide.');
    }

    const header = rows[0].map((cell) => cell.trim().toLowerCase());
    const emailIdx = header.indexOf('email');
    const firstNameIdx = header.indexOf('first_name');
    const lastNameIdx = header.indexOf('last_name');

    if (emailIdx === -1) {
      throw new ConflictException('La colonne "email" est requise dans le CSV.');
    }

    const dataRows = rows.slice(1).slice(0, MAX_IMPORT_ROWS);
    const errors: Array<{ row: number; message: string }> = [];
    const validEntries: Array<{ email: string; firstName: string; lastName: string }> = [];
    const seenEmails = new Set<string>();

    dataRows.forEach((cells, index) => {
      const email = (cells[emailIdx] ?? '').trim().toLowerCase();
      const firstName = (cells[firstNameIdx] ?? '').trim() || '—';
      const lastName = (cells[lastNameIdx] ?? '').trim() || '—';
      const rowNumber = index + 2;

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.push({ row: rowNumber, message: `Email invalide: "${cells[emailIdx] ?? ''}"` });
        return;
      }
      if (seenEmails.has(email)) {
        errors.push({ row: rowNumber, message: `Email en doublon dans le fichier: ${email}` });
        return;
      }
      seenEmails.add(email);
      validEntries.push({ email, firstName, lastName });
    });

    const [job] = await this.database.client
      .insert(importJobs)
      .values({
        organizationId,
        type: 'EMPLOYEES_CSV',
        status: 'PROCESSING',
        totalCount: dataRows.length,
        createdBy,
      })
      .returning();

    const existingEmails = new Set(
      (await this.listAllActive(organizationId)).map((employee) => employee.email),
    );

    let successCount = 0;
    for (const entry of validEntries) {
      if (existingEmails.has(entry.email)) {
        errors.push({ row: 0, message: `Déjà présent: ${entry.email}` });
        continue;
      }
      await this.database.client.insert(employees).values({
        organizationId,
        email: entry.email,
        firstName: entry.firstName,
        lastName: entry.lastName,
      });
      existingEmails.add(entry.email);
      successCount += 1;
    }

    const failureCount = dataRows.length - successCount;
    const status = failureCount === 0 ? 'COMPLETED' : successCount === 0 ? 'FAILED' : 'PARTIAL_FAILURE';

    const [updatedJob] = await this.database.client
      .update(importJobs)
      .set({
        status,
        successCount,
        failureCount,
        errors: errors.slice(0, 200),
        completedAt: new Date(),
      })
      .where(eq(importJobs.id, job.id))
      .returning();

    return updatedJob;
  }

  async getImportJob(organizationId: string, jobId: string) {
    const [job] = await this.database.client
      .select()
      .from(importJobs)
      .where(and(eq(importJobs.id, jobId), eq(importJobs.organizationId, organizationId)));

    if (!job) {
      throw new NotFoundException('Import introuvable.');
    }
    return job;
  }

  private async findActiveByEmail(organizationId: string, email: string) {
    const [existing] = await this.database.client
      .select({ id: employees.id })
      .from(employees)
      .where(
        and(
          eq(employees.organizationId, organizationId),
          eq(employees.email, email),
          isNull(employees.deletedAt),
        ),
      );
    return existing;
  }

  private async setGroups(employeeId: string, groupIds: string[]) {
    await this.database.client.delete(employeeGroups).where(eq(employeeGroups.employeeId, employeeId));
    if (groupIds.length > 0) {
      await this.database.client
        .insert(employeeGroups)
        .values(groupIds.map((groupId) => ({ employeeId, groupId })));
    }
  }

  private async attachGroups(organizationId: string, rows: (typeof employees.$inferSelect)[]) {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const links = await this.database.client
      .select({ employeeId: employeeGroups.employeeId, groupId: groups.id, groupName: groups.name })
      .from(employeeGroups)
      .innerJoin(groups, eq(groups.id, employeeGroups.groupId))
      .where(and(inArray(employeeGroups.employeeId, ids), eq(groups.organizationId, organizationId)));

    const byEmployee = new Map<string, Array<{ id: string; name: string }>>();
    for (const link of links) {
      const list = byEmployee.get(link.employeeId) ?? [];
      list.push({ id: link.groupId, name: link.groupName });
      byEmployee.set(link.employeeId, list);
    }

    return rows.map((row) => ({ ...row, groups: byEmployee.get(row.id) ?? [] }));
  }
}
