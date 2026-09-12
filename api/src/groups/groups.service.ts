import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, eq } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { employeeGroups, groups } from '../db/schema';

@Injectable()
export class GroupsService {
  constructor(private readonly database: DatabaseService) {}

  async list(organizationId: string) {
    const rows = await this.database.client
      .select({
        id: groups.id,
        name: groups.name,
        createdAt: groups.createdAt,
        memberCount: count(employeeGroups.employeeId),
      })
      .from(groups)
      .leftJoin(employeeGroups, eq(employeeGroups.groupId, groups.id))
      .where(eq(groups.organizationId, organizationId))
      .groupBy(groups.id)
      .orderBy(groups.name);

    return rows.map((row) => ({ ...row, memberCount: Number(row.memberCount) }));
  }

  async create(organizationId: string, name: string) {
    const [existing] = await this.database.client
      .select({ id: groups.id })
      .from(groups)
      .where(and(eq(groups.organizationId, organizationId), eq(groups.name, name)));

    if (existing) {
      throw new ConflictException('Un groupe porte déjà ce nom.');
    }

    const [created] = await this.database.client
      .insert(groups)
      .values({ organizationId, name })
      .returning();

    return created;
  }

  async delete(organizationId: string, id: string) {
    const [existing] = await this.database.client
      .select({ id: groups.id })
      .from(groups)
      .where(and(eq(groups.id, id), eq(groups.organizationId, organizationId)));

    if (!existing) {
      throw new NotFoundException('Groupe introuvable.');
    }

    await this.database.client.delete(groups).where(eq(groups.id, id));
    return { id, deleted: true };
  }

  /** Validates that the given group ids belong to the organization; throws otherwise. */
  async assertOwnership(organizationId: string, groupIds: string[]) {
    if (groupIds.length === 0) return;
    const rows = await this.database.client
      .select({ id: groups.id })
      .from(groups)
      .where(eq(groups.organizationId, organizationId));
    const validIds = new Set(rows.map((row) => row.id));
    const invalid = groupIds.filter((id) => !validIds.has(id));
    if (invalid.length > 0) {
      throw new NotFoundException('Un ou plusieurs groupes sont introuvables.');
    }
  }
}
