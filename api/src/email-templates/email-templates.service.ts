import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, isNull, or } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { emailTemplates } from '../db/schema';
import { sanitizeTemplateHtml } from '../common/html-sanitizer';
import { CreateEmailTemplateDto } from './dto';

@Injectable()
export class EmailTemplatesService {
  constructor(private readonly database: DatabaseService) {}

  private sanitizeBody(input: Pick<CreateEmailTemplateDto, 'contentType' | 'body'>) {
    return input.contentType === 'HTML' ? sanitizeTemplateHtml(input.body) : input.body;
  }

  async list(organizationId: string) {
    return this.database.client
      .select()
      .from(emailTemplates)
      .where(
        or(
          and(isNull(emailTemplates.organizationId), eq(emailTemplates.isActive, true)),
          eq(emailTemplates.organizationId, organizationId),
        ),
      )
      .orderBy(emailTemplates.category, emailTemplates.name);
  }

  async get(organizationId: string, id: string) {
    const [template] = await this.database.client
      .select()
      .from(emailTemplates)
      .where(
        and(
          eq(emailTemplates.id, id),
          or(
            and(isNull(emailTemplates.organizationId), eq(emailTemplates.isActive, true)),
            eq(emailTemplates.organizationId, organizationId),
          ),
        ),
      );

    if (!template) {
      throw new NotFoundException('Template introuvable.');
    }
    return template;
  }

  async create(organizationId: string, userId: string, input: CreateEmailTemplateDto) {
    const [created] = await this.database.client
      .insert(emailTemplates)
      .values({
        organizationId,
        name: input.name,
        subject: input.subject,
        category: input.category ?? 'Général',
        contentType: input.contentType,
        body: this.sanitizeBody(input),
        createdBy: userId,
      })
      .returning();
    return created;
  }

  async update(organizationId: string, id: string, input: CreateEmailTemplateDto) {
    const [existing] = await this.database.client.select().from(emailTemplates).where(eq(emailTemplates.id, id));
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Template introuvable.');
    }

    const [updated] = await this.database.client
      .update(emailTemplates)
      .set({
        name: input.name,
        subject: input.subject,
        category: input.category ?? 'Général',
        contentType: input.contentType,
        body: this.sanitizeBody(input),
        updatedAt: new Date(),
      })
      .where(eq(emailTemplates.id, id))
      .returning();
    return updated;
  }

  async delete(organizationId: string, id: string) {
    const [existing] = await this.database.client.select().from(emailTemplates).where(eq(emailTemplates.id, id));
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Template introuvable.');
    }
    await this.database.client.delete(emailTemplates).where(eq(emailTemplates.id, id));
    return { id, deleted: true };
  }

  async duplicate(organizationId: string, userId: string, id: string) {
    const source = await this.get(organizationId, id);
    return this.create(organizationId, userId, {
      name: `${source.name} (copie)`,
      subject: source.subject,
      category: source.category,
      contentType: source.contentType,
      body: source.body,
    });
  }

  // --- Platform-admin surface ---

  async adminList() {
    return this.database.client
      .select()
      .from(emailTemplates)
      .where(isNull(emailTemplates.organizationId))
      .orderBy(emailTemplates.category, emailTemplates.name);
  }

  async adminCreate(userId: string, input: CreateEmailTemplateDto) {
    const [created] = await this.database.client
      .insert(emailTemplates)
      .values({
        organizationId: null,
        name: input.name,
        subject: input.subject,
        category: input.category ?? 'Général',
        contentType: input.contentType,
        body: this.sanitizeBody(input),
        createdBy: userId,
      })
      .returning();
    return created;
  }

  async adminUpdate(id: string, input: CreateEmailTemplateDto) {
    const template = await this.requireSystemTemplate(id);
    const [updated] = await this.database.client
      .update(emailTemplates)
      .set({
        name: input.name,
        subject: input.subject,
        category: input.category ?? 'Général',
        contentType: input.contentType,
        body: this.sanitizeBody(input),
        updatedAt: new Date(),
      })
      .where(eq(emailTemplates.id, template.id))
      .returning();
    return updated;
  }

  async adminSetActive(id: string, isActive: boolean) {
    const template = await this.requireSystemTemplate(id);
    const [updated] = await this.database.client
      .update(emailTemplates)
      .set({ isActive, updatedAt: new Date() })
      .where(eq(emailTemplates.id, template.id))
      .returning();
    return updated;
  }

  async adminDelete(id: string) {
    await this.requireSystemTemplate(id);
    await this.database.client.delete(emailTemplates).where(eq(emailTemplates.id, id));
    return { id, deleted: true };
  }

  private async requireSystemTemplate(id: string) {
    const [template] = await this.database.client.select().from(emailTemplates).where(eq(emailTemplates.id, id));
    if (!template) {
      throw new NotFoundException('Template introuvable.');
    }
    if (template.organizationId !== null) {
      throw new ForbiddenException("Ce template appartient à une organisation cliente.");
    }
    return template;
  }
}
