import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, eq, isNull, or } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { trainingAssignments, trainingModules } from '../db/schema';
import { CreateTrainingDto } from './dto';

@Injectable()
export class TrainingService {
  constructor(private readonly database: DatabaseService) {}

  async list(organizationId: string) {
    const modules = await this.database.client
      .select()
      .from(trainingModules)
      .where(or(isNull(trainingModules.organizationId), eq(trainingModules.organizationId, organizationId)))
      .orderBy(trainingModules.category, trainingModules.title);

    const assignmentRows = await this.database.client
      .select({
        trainingId: trainingAssignments.trainingId,
        status: trainingAssignments.status,
        total: count(),
      })
      .from(trainingAssignments)
      .where(eq(trainingAssignments.organizationId, organizationId))
      .groupBy(trainingAssignments.trainingId, trainingAssignments.status);

    const statsByModule = new Map<string, { assigned: number; completed: number }>();
    for (const row of assignmentRows) {
      const stats = statsByModule.get(row.trainingId) ?? { assigned: 0, completed: 0 };
      stats.assigned += Number(row.total);
      if (row.status === 'COMPLETED') stats.completed += Number(row.total);
      statsByModule.set(row.trainingId, stats);
    }

    return modules.map((module) => ({
      ...module,
      isSystem: module.organizationId === null,
      stats: statsByModule.get(module.id) ?? { assigned: 0, completed: 0 },
    }));
  }

  async get(organizationId: string, id: string) {
    const [module] = await this.database.client
      .select()
      .from(trainingModules)
      .where(
        and(
          eq(trainingModules.id, id),
          or(isNull(trainingModules.organizationId), eq(trainingModules.organizationId, organizationId)),
        ),
      );

    if (!module) {
      throw new NotFoundException('Formation introuvable.');
    }
    return module;
  }

  async create(organizationId: string, input: CreateTrainingDto) {
    const [created] = await this.database.client
      .insert(trainingModules)
      .values({
        organizationId,
        title: input.title,
        category: input.category,
        durationMinutes: input.durationMinutes ?? 5,
        content: { steps: input.steps ?? [] },
        quiz: { questions: input.questions ?? [] },
      })
      .returning();
    return created;
  }

  async update(organizationId: string, id: string, input: CreateTrainingDto) {
    const module = await this.get(organizationId, id);
    if (module.organizationId !== organizationId) {
      throw new ForbiddenException('Impossible de modifier une formation système.');
    }

    const [updated] = await this.database.client
      .update(trainingModules)
      .set({
        title: input.title,
        category: input.category,
        durationMinutes: input.durationMinutes ?? module.durationMinutes,
        content: { steps: input.steps ?? [] },
        quiz: { questions: input.questions ?? [] },
      })
      .where(eq(trainingModules.id, id))
      .returning();
    return updated;
  }

  async delete(organizationId: string, id: string) {
    const module = await this.get(organizationId, id);
    if (module.organizationId !== organizationId) {
      throw new ForbiddenException('Impossible de supprimer une formation système.');
    }
    await this.database.client.delete(trainingModules).where(eq(trainingModules.id, id));
    return { id, deleted: true };
  }

  async assign(organizationId: string, trainingId: string, employeeId: string, campaignId?: string) {
    const [existing] = await this.database.client
      .select({ id: trainingAssignments.id })
      .from(trainingAssignments)
      .where(
        and(
          eq(trainingAssignments.organizationId, organizationId),
          eq(trainingAssignments.trainingId, trainingId),
          eq(trainingAssignments.employeeId, employeeId),
          campaignId ? eq(trainingAssignments.campaignId, campaignId) : isNull(trainingAssignments.campaignId),
        ),
      );

    if (existing) return existing;

    const [created] = await this.database.client
      .insert(trainingAssignments)
      .values({ organizationId, trainingId, employeeId, campaignId, status: 'ASSIGNED' })
      .returning();
    return created;
  }
}
