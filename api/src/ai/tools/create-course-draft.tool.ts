import { Injectable } from '@nestjs/common';
import type OpenAI from 'openai';
import { CourseContentError, validateCourseDocument, type CourseDocument } from '../../training/course-content';
import { DatabaseService } from '../../db/database.service';
import { ModulesService } from '../../modules/modules.service';
import { TrainingService } from '../../training/training.service';
import { requirePermission } from '../ai-permission';
import type { AiTool, ToolContext } from '../ai-assistant.types';
import { buildCourseDocument, type RawCourse } from './course-draft-mapper';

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
    private readonly training: TrainingService,
  ) {}

  readonly definition: OpenAI.Chat.Completions.ChatCompletionFunctionTool = {
    type: 'function',
    function: {
      name: 'create_course_draft',
      description:
        "Crée un brouillon complet de formation (cours) dans Course Studio, avec son contenu pédagogique — diapositives, points clés, conseils sécurité, checklist, questions, résumé. Le brouillon est créé tout de suite mais n'est jamais publié ni visible des employés : l'administrateur le relit, l'ajuste si besoin et le publie lui-même depuis l'éditeur. Utilise cet outil dès qu'on te demande de créer, rédiger ou générer un cours sur un sujet de sensibilisation à la cybersécurité.",
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Titre du cours' },
          description: { type: 'string', description: 'Description courte (1-2 phrases), affichée dans la bibliothèque' },
          category: { type: 'string', description: 'Ex. Phishing, Mots de passe, Authentification (MFA), Ingénierie sociale, Sécurité e-mail, Télétravail, Protection des données, Sécurité générale, Fondamentaux' },
          difficulty: { type: 'string', enum: ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'] },
          durationMinutes: { type: 'integer', description: 'Durée estimée en minutes' },
          objectives: { type: 'array', items: { type: 'string' }, description: '3 à 5 objectifs pédagogiques, phrases courtes commençant par un verbe' },
          sections: {
            type: 'array',
            description: 'Les parties du cours, dans l’ordre de lecture',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                items: {
                  type: 'array',
                  description: 'Le contenu de cette partie, dans l’ordre',
                  items: {
                    type: 'object',
                    properties: {
                      type: { type: 'string', enum: ['SLIDE', 'KEY_POINT', 'SECURITY_TIP', 'CHECKLIST', 'SUMMARY', 'QUESTION'] },
                      title: { type: 'string', description: 'Pour SLIDE, KEY_POINT, SECURITY_TIP, CHECKLIST, SUMMARY' },
                      content: { type: 'string', description: 'Pour SLIDE uniquement : texte en HTML simple (balises autorisées : p, b, strong, i, em, ul, ol, li, h2, h3, blockquote, a)' },
                      body: { type: 'string', description: 'Pour KEY_POINT ou SECURITY_TIP : texte brut' },
                      lines: { type: 'array', items: { type: 'string' }, description: 'Pour CHECKLIST : les lignes à cocher' },
                      points: { type: 'array', items: { type: 'string' }, description: 'Pour SUMMARY : les points clés à retenir' },
                      questionKind: { type: 'string', enum: ['SINGLE', 'MULTIPLE', 'TRUE_FALSE'], description: 'Pour QUESTION uniquement' },
                      prompt: { type: 'string', description: 'Pour QUESTION : l’intitulé de la question' },
                      options: {
                        type: 'array',
                        description: 'Pour QUESTION de type SINGLE ou MULTIPLE : entre 2 et 6 réponses possibles',
                        items: { type: 'object', properties: { text: { type: 'string' }, correct: { type: 'boolean' } }, required: ['text', 'correct'] },
                      },
                      correctAnswer: { type: 'boolean', description: 'Pour QUESTION de type TRUE_FALSE uniquement : true (Vrai) ou false (Faux)' },
                      explanationCorrect: { type: 'string', description: 'Pour QUESTION : pourquoi la bonne réponse est la bonne' },
                      explanationIncorrect: { type: 'string', description: 'Pour QUESTION : ce qu’il fallait repérer à la place' },
                    },
                    required: ['type'],
                  },
                },
              },
              required: ['title', 'items'],
            },
          },
        },
        required: ['title', 'sections'],
      },
    },
  };

  async execute(ctx: ToolContext, input: RawCourse): Promise<unknown> {
    await this.modules.assertEnabled(ctx.organizationId, 'TRAINING');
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
