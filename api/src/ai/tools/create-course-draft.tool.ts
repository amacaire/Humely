import { Injectable } from '@nestjs/common';
import type OpenAI from 'openai';
import { CourseContentError, validateCourseDocument, type CourseDocument } from '../../training/course-content';
import { DatabaseService } from '../../db/database.service';
import { ModulesService } from '../../modules/modules.service';
import { EntitlementsService } from '../../commercial/entitlements.service';
import { TrainingService } from '../../training/training.service';
import { requirePermission } from '../ai-permission';
import type { AiTool, ToolContext } from '../ai-assistant.types';
import { buildCourseDocument, type RawCourse } from './course-draft-mapper';
import { COURSE_DRAFT_PARAMETERS } from './course-draft-schema';

const asString = (v: unknown): string => (typeof v === 'string' ? v : '');

/**
 * Lets the assistant draft a whole course directly into the Course Studio as a real DRAFT — never
 * published, never visible to any employee, exactly as if an author had typed it in by hand. Palier A
 * (see the plan): creating a draft has no external effect, so the tool executes it immediately rather
 * than only proposing it — publishing stays a separate, always-manual step in the Studio itself.
 */
@Injectable()
export class CreateCourseDraftTool implements AiTool {
  constructor(
    private readonly database: DatabaseService,
    private readonly modules: ModulesService,
    private readonly entitlements: EntitlementsService,
    private readonly training: TrainingService,
  ) {}

  readonly definition: OpenAI.Chat.Completions.ChatCompletionFunctionTool = {
    type: 'function',
    function: {
      name: 'create_course_draft',
      description:
        "Crée un brouillon complet de formation (cours) dans Course Studio, avec son contenu pédagogique — diapositives, points clés, conseils sécurité, checklist, questions, résumé. Le brouillon est créé tout de suite mais n'est jamais publié ni visible des employés : l'administrateur le relit, l'ajuste si besoin et le publie lui-même depuis l'éditeur. Utilise cet outil dès qu'on te demande de créer, rédiger ou générer un cours sur un sujet de sensibilisation à la cybersécurité.",
      parameters: COURSE_DRAFT_PARAMETERS,
    },
  };

  async execute(ctx: ToolContext, input: RawCourse): Promise<unknown> {
    await this.modules.assertEnabled(ctx.organizationId, 'TRAINING');
    await this.entitlements.assertFeature(ctx.organizationId, 'course.studio');
    await requirePermission(this.database, ctx.authUser, ctx.organizationId, 'training.create');

    const title = asString(input.title).trim();
    if (!title) throw new Error('Un titre est requis pour créer un cours.');

    let content: CourseDocument;
    try {
      content = validateCourseDocument(buildCourseDocument(input));
    } catch (cause) {
      if (cause instanceof CourseContentError) throw new Error(`Contenu de cours invalide : ${cause.message}`);
      throw cause;
    }

    const training = await this.training.createDraft(ctx.organizationId, ctx.authUser.sub, {
      title,
      description: asString(input.description) || undefined,
      category: asString(input.category) || undefined,
      difficulty: input.difficulty === 'BEGINNER' || input.difficulty === 'INTERMEDIATE' || input.difficulty === 'ADVANCED' ? input.difficulty : undefined,
      durationMinutes: typeof input.durationMinutes === 'number' && Number.isFinite(input.durationMinutes) ? Math.round(input.durationMinutes) : undefined,
    });

    const draft = await this.training.getContent(ctx.organizationId, training.id);
    await this.training.updateContent(ctx.organizationId, training.id, draft.revision, content);

    const itemsCount = content.sections.reduce((total, section) => total + section.items.length, 0);
    return {
      trainingId: training.id,
      title,
      status: 'DRAFT',
      sectionsCount: content.sections.length,
      itemsCount,
      editPath: `/formations/${training.id}/edit`,
    };
  }
}
