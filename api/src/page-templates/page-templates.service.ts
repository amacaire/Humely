import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, isNull, or } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { pageTemplates } from '../db/schema';
import { sanitizeTemplateHtml } from '../common/html-sanitizer';
import { CreatePageTemplateDto } from './dto';

@Injectable()
export class PageTemplatesService {
  constructor(private readonly database: DatabaseService) {}

  private sanitizeBody(input: Pick<CreatePageTemplateDto, 'contentType' | 'body'>) {
    return input.contentType === 'HTML' ? sanitizeTemplateHtml(input.body) : input.body;
  }

  async list(organizationId: string) {
    return this.database.client
      .select()
      .from(pageTemplates)
      .where(
        or(
          and(isNull(pageTemplates.organizationId), eq(pageTemplates.isActive, true)),
          eq(pageTemplates.organizationId, organizationId),
        ),
      )
      .orderBy(pageTemplates.category, pageTemplates.name);
  }

  async get(organizationId: string, id: string) {
    const [template] = await this.database.client
      .select()
      .from(pageTemplates)
      .where(
        and(
          eq(pageTemplates.id, id),
          or(
            and(isNull(pageTemplates.organizationId), eq(pageTemplates.isActive, true)),
            eq(pageTemplates.organizationId, organizationId),
          ),
        ),
      );

    if (!template) {
      throw new NotFoundException('Template introuvable.');
    }
    return template;
  }

  async create(organizationId: string, userId: string, input: CreatePageTemplateDto) {
    const [created] = await this.database.client
      .insert(pageTemplates)
      .values({
        organizationId,
        name: input.name,
        description: input.description ?? '',
        category: input.category ?? 'Général',
        contentType: input.contentType,
        body: this.sanitizeBody(input),
        createdBy: userId,
      })
      .returning();
    return created;
  }

  async update(organizationId: string, id: string, input: CreatePageTemplateDto) {
    const [existing] = await this.database.client.select().from(pageTemplates).where(eq(pageTemplates.id, id));
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Template introuvable.');
    }

    const [updated] = await this.database.client
      .update(pageTemplates)
      .set({
        name: input.name,
        description: input.description ?? '',
        category: input.category ?? 'Général',
        contentType: input.contentType,
        body: this.sanitizeBody(input),
        updatedAt: new Date(),
      })
      .where(eq(pageTemplates.id, id))
      .returning();
    return updated;
  }

  async delete(organizationId: string, id: string) {
    const [existing] = await this.database.client.select().from(pageTemplates).where(eq(pageTemplates.id, id));
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Template introuvable.');
    }
    await this.database.client.delete(pageTemplates).where(eq(pageTemplates.id, id));
    return { id, deleted: true };
  }

  async duplicate(organizationId: string, userId: string, id: string) {
    const source = await this.get(organizationId, id);
    return this.create(organizationId, userId, {
      name: `${source.name} (copie)`,
      description: source.description,
      category: source.category,
      contentType: source.contentType,
      body: source.body,
    });
  }

  // --- Platform-admin surface (Humely staff managing the system library) ---

  async adminList() {
    return this.database.client
      .select()
      .from(pageTemplates)
      .where(isNull(pageTemplates.organizationId))
      .orderBy(pageTemplates.category, pageTemplates.name);
  }

  async adminCreate(userId: string, input: CreatePageTemplateDto) {
    const [created] = await this.database.client
      .insert(pageTemplates)
      .values({
        organizationId: null,
        name: input.name,
        description: input.description ?? '',
        category: input.category ?? 'Général',
        contentType: input.contentType,
        body: this.sanitizeBody(input),
        createdBy: userId,
      })
      .returning();
    return created;
  }

  async adminUpdate(id: string, input: CreatePageTemplateDto) {
    const template = await this.requireSystemTemplate(id);
    const [updated] = await this.database.client
      .update(pageTemplates)
      .set({
        name: input.name,
        description: input.description ?? '',
        category: input.category ?? 'Général',
        contentType: input.contentType,
        body: this.sanitizeBody(input),
        updatedAt: new Date(),
      })
      .where(eq(pageTemplates.id, template.id))
      .returning();
    return updated;
  }

  async adminSetActive(id: string, isActive: boolean) {
    const template = await this.requireSystemTemplate(id);
    const [updated] = await this.database.client
      .update(pageTemplates)
      .set({ isActive, updatedAt: new Date() })
      .where(eq(pageTemplates.id, template.id))
      .returning();
    return updated;
  }

  async adminDelete(id: string) {
    await this.requireSystemTemplate(id);
    await this.database.client.delete(pageTemplates).where(eq(pageTemplates.id, id));
    return { id, deleted: true };
  }

  private async requireSystemTemplate(id: string) {
    const [template] = await this.database.client.select().from(pageTemplates).where(eq(pageTemplates.id, id));
    if (!template) {
      throw new NotFoundException('Template introuvable.');
    }
    if (template.organizationId !== null) {
      throw new ForbiddenException("Ce template appartient à une organisation cliente.");
    }
    return template;
  }
}
