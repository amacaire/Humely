import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { and, count, desc, eq, inArray } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { courseActivityInstances, courseActivityTemplates } from '../db/schema';
import type { CourseItem } from './course-content';
import { ActivityTemplateError, checkedItem, instantiateActivity, isAdvancedActivity, itemFingerprint, validateParameters, type ActivityParameter } from './course-activity';
import { ActivityTemplateCreateDto, ActivityTemplateUpdateDto } from './dto';
import { TrainingService } from './training.service';

type TemplateRow = typeof courseActivityTemplates.$inferSelect;

const failure = (error: unknown): never => {
  if (error instanceof ActivityTemplateError) throw new BadRequestException(error.message);
  throw error;
};

/** What an organisation sees of a template: how it is presented and what it may customise — never a draft, a retired one, or the derived-form patterns. */
function present(row: TemplateRow) {
  const parameters = row.parameters as ActivityParameter[];
  let preview: CourseItem | null = null;
  try { preview = instantiateActivity(row.content as CourseItem, parameters, {}, 'preview'); } catch { /* a template that cannot be previewed is never published */ }
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    description: row.description,
    objective: row.objective,
    category: row.category,
    difficulty: row.difficulty,
    durationMinutes: row.durationMinutes,
    version: row.version,
    parameters: parameters.map(({ key, label, hint, kind, defaultValue, maxLength }) => ({ key, label, hint, kind, defaultValue, maxLength })),
    preview,
  };
}

/**
 * The library of interactive activities. Humely staff (the admin controller) design the templates; organisations (the trainings controller) only read the published
 * ones and use them — which makes an independent copy in their course and records its fingerprint, the proof the server later asks for before accepting such an
 * activity in that course (TrainingService.updateContent). Nothing here lets an organisation write a template or an activity of its own making.
 */
@Injectable()
export class CourseActivityService {
  constructor(
    private readonly database: DatabaseService,
    private readonly trainings: TrainingService,
  ) {}

  // --- organisations: read the library, use an activity ---------------------------------------------------------------------------

  async listPublished() {
    const rows = await this.database.client.select().from(courseActivityTemplates).where(eq(courseActivityTemplates.status, 'PUBLISHED')).orderBy(courseActivityTemplates.title);
    return rows.map(present);
  }

  /** A copy of a published template for one of the organisation's own courses, with the values typed for its parameters. It is returned, not written into the course: the
   * studio adds it and saves like any other change; the fingerprint recorded here is what makes that save acceptable. */
  async instantiate(organizationId: string, authorId: string, trainingId: string, templateId: string, values: Record<string, unknown> = {}) {
    await this.trainings.requireEditable(organizationId, trainingId);
    const [template] = await this.database.client.select().from(courseActivityTemplates).where(and(eq(courseActivityTemplates.id, templateId), eq(courseActivityTemplates.status, 'PUBLISHED')));
    if (!template) throw new NotFoundException('Activité introuvable.');
    const parameters = template.parameters as ActivityParameter[];
    const known = new Set(parameters.map((p) => p.key));
    const unknown = Object.keys(values).filter((key) => !known.has(key));
    if (unknown.length > 0) throw new BadRequestException(`Paramètre inconnu : ${unknown[0]}.`);
    let item: CourseItem;
    try {
      item = instantiateActivity(template.content as CourseItem, parameters, values, `item_${randomUUID().slice(0, 8)}`);
    } catch (error) {
      return failure(error);
    }
    await this.database.client
      .insert(courseActivityInstances)
      .values({ organizationId, trainingId, templateId: template.id, templateVersion: template.version, fingerprint: itemFingerprint(item), createdBy: authorId })
      .onConflictDoNothing();
    return { item, templateId: template.id, templateVersion: template.version };
  }

  // --- Humely staff: design the templates ----------------------------------------------------------------------------------------

  async listAll() {
    const rows = await this.database.client.select().from(courseActivityTemplates).orderBy(desc(courseActivityTemplates.updatedAt));
    const used = rows.length === 0 ? [] : await this.database.client.select({ templateId: courseActivityInstances.templateId, uses: count() }).from(courseActivityInstances).where(inArray(courseActivityInstances.templateId, rows.map((r) => r.id))).groupBy(courseActivityInstances.templateId);
    const usage = new Map(used.map((u) => [u.templateId, Number(u.uses)]));
    return rows.map((row) => ({ ...present(row), status: row.status, publishedAt: row.publishedAt, updatedAt: row.updatedAt, parameters: row.parameters, content: row.content, uses: usage.get(row.id) ?? 0 }));
  }

  private async require(id: string): Promise<TemplateRow> {
    const [row] = await this.database.client.select().from(courseActivityTemplates).where(eq(courseActivityTemplates.id, id));
    if (!row) throw new NotFoundException('Modèle d’activité introuvable.');
    return row;
  }

  async get(id: string) {
    const row = await this.require(id);
    return { ...present(row), status: row.status, publishedAt: row.publishedAt, updatedAt: row.updatedAt, parameters: row.parameters, content: row.content };
  }

  private checkContent(raw: Record<string, unknown>): CourseItem {
    try {
      const item = checkedItem(raw as unknown as CourseItem);
      if (!isAdvancedActivity(item)) throw new ActivityTemplateError('Seules les activités interactives (email, boîte mail, scénario, association, simulateur) peuvent devenir des modèles.');
      return item;
    } catch (error) {
      return failure(error);
    }
  }

  async create(authorId: string, input: ActivityTemplateCreateDto) {
    const item = this.checkContent(input.item);
    let parameters: ActivityParameter[];
    try { parameters = validateParameters(input.parameters, item); } catch (error) { return failure(error); }
    const [row] = await this.database.client
      .insert(courseActivityTemplates)
      .values({ kind: item.type, title: input.title, description: input.description ?? '', objective: input.objective ?? '', category: input.category ?? 'Sécurité générale', difficulty: input.difficulty ?? null, durationMinutes: input.durationMinutes ?? null, content: item, parameters, createdBy: authorId })
      .returning();
    return this.get(row.id);
  }

  async update(id: string, input: ActivityTemplateUpdateDto) {
    const row = await this.require(id);
    const changes: Partial<typeof courseActivityTemplates.$inferInsert> = { updatedAt: new Date() };
    let content = row.content as CourseItem;
    if (input.item !== undefined) {
      const next = this.checkContent(input.item);
      if (next.type !== row.kind) throw new BadRequestException('Le type de l’activité ne peut pas changer : créez un autre modèle.');
      content = next;
      changes.content = next;
      changes.version = row.version + 1;
    }
    // The parameters are always checked against the content they will customise (given now, or the stored one).
    if (input.parameters !== undefined || input.item !== undefined) {
      try { changes.parameters = validateParameters(input.parameters ?? row.parameters, content); } catch (error) { return failure(error); }
    }
    if (input.title !== undefined) changes.title = input.title;
    if (input.description !== undefined) changes.description = input.description;
    if (input.objective !== undefined) changes.objective = input.objective;
    if (input.category !== undefined) changes.category = input.category;
    if (input.difficulty !== undefined) changes.difficulty = input.difficulty;
    if (input.durationMinutes !== undefined) changes.durationMinutes = input.durationMinutes;
    await this.database.client.update(courseActivityTemplates).set(changes).where(eq(courseActivityTemplates.id, id));
    return this.get(id);
  }

  async publish(id: string) {
    const row = await this.require(id);
    if (!row.title.trim() || !row.description.trim() || !row.objective.trim()) throw new BadRequestException('Un modèle publié doit avoir un nom, une description et un objectif pédagogique.');
    try { instantiateActivity(row.content as CourseItem, row.parameters as ActivityParameter[], {}, 'preview'); } catch (error) { return failure(error); }
    await this.database.client.update(courseActivityTemplates).set({ status: 'PUBLISHED', publishedAt: row.publishedAt ?? new Date(), updatedAt: new Date() }).where(eq(courseActivityTemplates.id, id));
    return this.get(id);
  }

  /** Withdrawn from the library: no organisation can pick it any more; every course that already uses it keeps working (its copy is independent). */
  async retire(id: string) {
    const row = await this.require(id);
    if (row.status !== 'PUBLISHED') throw new ConflictException('Seul un modèle publié peut être retiré.');
    await this.database.client.update(courseActivityTemplates).set({ status: 'RETIRED', updatedAt: new Date() }).where(eq(courseActivityTemplates.id, id));
    return this.get(id);
  }

  async remove(id: string) {
    const row = await this.require(id);
    if (row.status !== 'DRAFT') throw new ConflictException('Seul un brouillon peut être supprimé : retirez un modèle publié.');
    await this.database.client.delete(courseActivityTemplates).where(eq(courseActivityTemplates.id, id));
    return { id };
  }
}
