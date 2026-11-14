import { BadRequestException, ConflictException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import type OpenAI from 'openai';
import { TrainingService } from '../training/training.service';
import { AI_MODEL, createOpenRouterClient } from './ai-client';
import { classifySource, courseText, CourseContentError, finishGeneration, generationParameters, limitSource, mapGeneration, MAX_GENERATED_QUESTIONS, type GeneratedCourse, type ReviewedCourse } from './course-generation';
import { normalizeBrief, quizSystemPrompt, systemPrompt, userPrompt } from './course-prompts';
import { correctionMessage, reviewGenerated, shouldRegenerate, type GeneratedReview } from './course-quality';
import { randomBytes } from 'node:crypto';

const TOOL = 'propose_course_content';

/** The steps the generator really goes through, reported as they happen (never invented): the page shows exactly these. */
export type GenerationStep = 'reading' | 'writing' | 'checking' | 'fixing';

type Attempt = { mapped: GeneratedCourse; review: GeneratedReview; raw: { category?: unknown } };

/**
 * "Générer avec l'IA" in the Course Studio: a course (or questions) proposed from a subject, a public, a level, a duration and, optionally, a source
 * document or the course itself. Uses the SAME model client, guards (organisation switch, offer, quota) and course mapper/validator as the chat
 * assistant — no second AI stack. Every answer goes through the quality gate (course-quality.ts) before the author sees it, with at most ONE corrective
 * second try. Nothing is written to any course here: the answer is a reviewable proposal, added (or not) by the author, as a draft.
 */
@Injectable()
export class CourseGenerationService {
  private readonly logger = new Logger(CourseGenerationService.name);
  private readonly client: OpenAI;
  /** One generation at a time per organisation: a double click, a second tab or a retry never pays twice for the same answer. */
  private readonly running = new Set<string>();

  constructor(private readonly trainings: TrainingService) {
    this.client = createOpenRouterClient();
  }

  /** Reserves the organisation's slot; the returned function frees it. */
  acquire(key: string): () => void {
    if (this.running.has(key)) throw new ConflictException('Une génération est déjà en cours pour votre organisation. Attendez qu’elle se termine.');
    this.running.add(key);
    return () => { this.running.delete(key); };
  }

  /** From a brief, a document, or both. The document's text is extracted here (PDF or plain text); only its text and the brief leave the server. */
  async generate(input: { topic?: unknown; audience?: unknown; level?: unknown; minutes?: unknown }, file?: Buffer, onStep: (step: GenerationStep) => void = () => undefined, signal?: AbortSignal): Promise<ReviewedCourse & { sourceTruncated: boolean }> {
    const brief = normalizeBrief(input);
    let source: string | null = null;
    let truncated = false;
    if (file) {
      onStep('reading');
      const kind = classifySource(file);
      if (!kind) throw new BadRequestException('Format non pris en charge : importez un PDF ou un fichier texte (.txt, .md) de 10 Mo au maximum.');
      const limited = limitSource(kind === 'pdf' ? await this.pdfText(file) : file.toString('utf8'));
      if (limited.text.length < 200) throw new BadRequestException('Le document contient trop peu de texte exploitable (un PDF scanné, sans texte, ne peut pas être lu).');
      source = limited.text;
      truncated = limited.truncated;
    }
    if (!source && !brief.topic) throw new BadRequestException('Décrivez le sujet de la formation ou importez un document.');

    const system = systemPrompt(TOOL, source !== null);
    const user = userPrompt(brief, source);
    const parameters = generationParameters(source !== null);

    onStep('writing');
    const first: Attempt | null = await this.attempt(system, user, parameters, source, 'g', signal, onStep);
    let chosen = first;
    let regenerated = false;
    if (first === null || shouldRegenerate(first.review, first.mapped.itemCount + first.mapped.rejected.length)) {
      onStep('fixing');
      regenerated = true;
      this.logger.log(`Course generation: second try — ${first ? `${first.review.dropped.length} removed (${[...new Set(first.review.dropped.map((d) => d.kind))].join(', ') || 'none'}), ${first.review.sections.flatMap((s) => s.items).length} kept, ${first.review.sections.flatMap((s) => s.items).some((i) => i.type === 'QUESTION') ? 'with' : 'without'} question(s)` : 'first answer unreadable'}.`);
      const flat = first?.mapped.sections.flatMap((s) => s.items) ?? [];
      const note = first ? correctionMessage(first.review, flat) : 'Ta proposition précédente n’a pas pu être lue : réponds par un appel d’outil valide, avec des contenus complets.';
      const second = await this.attempt(system, `${user}\n\nCORRECTION À APPLIQUER :\n${note}`, parameters, source, 'g', signal, onStep).catch((cause) => {
        if (first === null) throw cause;
        return null;
      });
      // The better of the two: the one that keeps more usable contents.
      if (second && (first === null || second.review.sections.flatMap((s) => s.items).length >= first.review.sections.flatMap((s) => s.items).length)) chosen = second;
    }
    if (!chosen || chosen.review.sections.length === 0) throw new ServiceUnavailableException('L’assistant n’a proposé aucun contenu exploitable. Reformulez votre demande ou précisez le sujet.');

    const result = finishGeneration(chosen.mapped, chosen.review, { raw: chosen.raw, brief, regenerated, hasSource: source !== null });
    if (truncated) result.ambiguities.push('Le document est long : seul son début a été lu. Les parties suivantes ne sont pas couvertes.');
    return { ...result, sourceTruncated: truncated };
  }

  /** Questions proposed from the course's own text (its current draft). */
  async quiz(owner: string | null, trainingId: string, count: number): Promise<ReviewedCourse> {
    const draft = await this.trainings.getContent(owner, trainingId);
    const text = courseText(draft.content.sections);
    if (text.length < 200) throw new BadRequestException('Le cours contient trop peu de texte pour en tirer des questions : ajoutez d’abord des diapositives ou des points clés.');
    const wanted = Math.min(Math.max(Math.round(count) || 5, 1), MAX_GENERATED_QUESTIONS);
    const raw = await this.callModel(quizSystemPrompt(TOOL), `Propose ${wanted} questions.\n\nTEXTE DE LA FORMATION :\n<<<TEXTE\n${text}\nTEXTE>>>`, generationParameters(true));
    const mapped = this.map(raw, text, 'q', { questionsOnly: true });
    const review = reviewGenerated(mapped.sections);
    if (review.sections.length === 0) throw new ServiceUnavailableException('Aucune question exploitable n’a été proposée. Réessayez.');
    return finishGeneration(mapped, review, { raw: {}, brief: null, regenerated: false, hasSource: true });
  }

  /** One model call, mapped and checked. null = the answer could not be read as a course at all (the caller decides whether a second try is worth it). */
  private async attempt(system: string, user: string, parameters: Record<string, unknown>, source: string | null, salt: string, signal: AbortSignal | undefined, onStep: (step: GenerationStep) => void): Promise<Attempt | null> {
    const raw = await this.callModel(system, user, parameters, signal);
    onStep('checking');
    let mapped: GeneratedCourse;
    try {
      mapped = mapGeneration(raw as Parameters<typeof mapGeneration>[0], source, `${salt}${randomBytes(3).toString('hex')}`);
    } catch (cause) {
      if (cause instanceof CourseContentError) {
        this.logger.warn(`Unusable course proposal: ${cause.message}`);
        return null;
      }
      throw cause;
    }
    const review = reviewGenerated(mapped.sections, mapped.objectives);
    // What the studio itself would have refused counts as removed too, and weighs on the decision to ask for a second try.
    review.dropped.push(...mapped.rejected.map((r) => ({ kind: 'invalid' as const, label: r.label, message: r.message, drop: true })));
    return { mapped, review, raw: raw as { category?: unknown } };
  }

  private map(raw: unknown, source: string | null, salt: string, opts: { questionsOnly?: boolean } = {}): GeneratedCourse {
    try {
      const result = mapGeneration(raw as Parameters<typeof mapGeneration>[0], source, `${salt}${randomBytes(3).toString('hex')}`, opts);
      if (result.itemCount === 0) throw new ServiceUnavailableException('L’assistant n’a proposé aucun contenu exploitable. Reformulez votre demande.');
      return result;
    } catch (cause) {
      if (cause instanceof CourseContentError) {
        this.logger.warn(`Unusable course proposal: ${cause.message}`);
        throw new ServiceUnavailableException('La proposition de l’assistant était invalide. Réessayez.');
      }
      throw cause;
    }
  }

  private async callModel(system: string, user: string, parameters: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
    let response: OpenAI.Chat.Completions.ChatCompletion;
    try {
      response = await this.client.chat.completions.create(
        {
          model: AI_MODEL,
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
          tools: [{ type: 'function', function: { name: TOOL, description: 'Propose le contenu pédagogique.', parameters } }],
          tool_choice: { type: 'function', function: { name: TOOL } },
          // The model reasons before it writes; most of the waiting is that. A low effort keeps the proposal as good (the quality gate checks it either way) and shorter to wait for.
          reasoning: { effort: 'low' },
        } as OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming,
        { signal },
      );
    } catch (cause) {
      this.logger.error(`OpenRouter call failed: ${cause instanceof Error ? cause.message : cause}`);
      throw new ServiceUnavailableException('L’assistant est momentanément indisponible. Réessayez dans un instant.');
    }
    const call = response.choices[0]?.message.tool_calls?.[0];
    if (!call || call.type !== 'function') throw new ServiceUnavailableException('L’assistant n’a pas renvoyé de proposition exploitable. Reformulez votre demande.');
    try {
      return JSON.parse(call.function.arguments);
    } catch {
      throw new ServiceUnavailableException('La réponse de l’assistant était invalide. Réessayez.');
    }
  }

  /** Text of a PDF, page by page (at most 80 pages). unpdf is ESM-only: loaded on demand. */
  private async pdfText(bytes: Buffer): Promise<string> {
    try {
      const { extractText, getDocumentProxy } = await import('unpdf');
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      const { text } = await extractText(pdf, { mergePages: false });
      return text.slice(0, 80).join('\n\n');
    } catch (cause) {
      this.logger.warn(`PDF could not be read: ${cause instanceof Error ? cause.message : cause}`);
      throw new BadRequestException('Ce PDF n’a pas pu être lu (fichier protégé ou abîmé ?).');
    }
  }
}
