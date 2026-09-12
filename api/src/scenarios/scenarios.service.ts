import { Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, isNull, or } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { scenarios } from '../db/schema';
import { CreateScenarioDto } from './dto';

@Injectable()
export class ScenariosService {
  constructor(private readonly database: DatabaseService) {}

  async list(organizationId: string) {
    return this.database.client
      .select()
      .from(scenarios)
      .where(or(isNull(scenarios.organizationId), eq(scenarios.organizationId, organizationId)))
      .orderBy(scenarios.category, scenarios.name);
  }

  async get(organizationId: string, id: string) {
    const [scenario] = await this.database.client
      .select()
      .from(scenarios)
      .where(
        and(
          eq(scenarios.id, id),
          or(isNull(scenarios.organizationId), eq(scenarios.organizationId, organizationId)),
        ),
      );

    if (!scenario) {
      throw new NotFoundException('Scénario introuvable.');
    }
    return scenario;
  }

  async create(organizationId: string, input: CreateScenarioDto) {
    const [created] = await this.database.client
      .insert(scenarios)
      .values({
        organizationId,
        source: 'CUSTOM',
        name: input.name,
        category: input.category,
        difficulty: input.difficulty ?? 'MEDIUM',
        subject: input.subject,
        senderName: input.senderName,
        senderEmail: input.senderEmail,
        bodyHtml: input.bodyHtml,
        redFlags: input.redFlags ?? [],
      })
      .returning();
    return created;
  }
}
