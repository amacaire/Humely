import { apiFetch, apiStream, apiUpload, HttpError } from './api';
import type { TemplateBlockDocument } from './template-blocks';

export type AssistantRole = 'user' | 'assistant';
export type AssistantHistoryMessage = { role: AssistantRole; content: string };

/** Mirrors api/src/ai/ai-assistant.service.ts's AssistantStreamEvent — hand-synced, same convention as
 * every other client/server type pair in this codebase (course-content.ts, template-blocks.ts...). */
export type AssistantStreamEvent =
  | { type: 'text_delta'; text: string }
  | { type: 'tool_call'; tool: string }
  | { type: 'tool_result'; tool: string; data: unknown }
  | { type: 'done' }
  | { type: 'error'; message: string };

/** One assistant turn: send the whole conversation so far (the API itself is stateless — see
 * ai-assistant.service.ts), get back a stream of events instead of one JSON reply. */
export function streamAssistantMessage(history: AssistantHistoryMessage[]) {
  return apiStream<AssistantStreamEvent>('/ai/assistant/message', { method: 'POST', body: JSON.stringify({ messages: history }) });
}

export type GeneratedTemplate = { name: string; subject: string; blocks: TemplateBlockDocument };

/** The one-shot "Générer avec l'IA" action on a template's own edit page (api/src/ai/template-generation.*)
 * — unlike streamAssistantMessage, a single request/response: nothing is saved, the caller drops the
 * returned `blocks` straight into its own BlockEditor state and the page's existing Save button does
 * the rest. Always sent as multipart (via apiUpload), even without a reference image — the server
 * route expects one single content type (see its own comment) rather than switching depending on
 * whether a file is attached. An attached image lets the person skip typing a brief entirely: the
 * server falls back to a vision-capable model and asks it to reproduce what's in the image. */
export function generateTemplate(kind: 'EMAIL' | 'LANDING_PAGE', brief: string, referenceImage?: File) {
  return apiUpload<GeneratedTemplate>('/ai/templates/generate', referenceImage ?? null, 'image', { kind, brief });
}

/** "Optimiser le prompt" — expands a short, rough brief into a detailed one, for the person to review
 * (and still edit) before generating the actual template with it. */
export async function optimizeTemplateBrief(kind: 'EMAIL' | 'LANDING_PAGE', brief: string): Promise<string> {
  const { brief: optimized } = await apiFetch<{ brief: string }>('/ai/templates/optimize-brief', { method: 'POST', body: JSON.stringify({ kind, brief }) });
  return optimized;
}

export type GenerationLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
export const GENERATION_MINUTES = [5, 10, 15, 20] as const;
export const GENERATION_LEVEL_LABEL: Record<GenerationLevel, string> = { BEGINNER: 'Débutant', INTERMEDIATE: 'Intermédiaire', ADVANCED: 'Avancé' };

/** What the automatic quality gate did to the proposal: what it removed, what deserves a second look, whether it asked the assistant for a second try. */
export type GenerationQuality = {
  checked: number;
  dropped: Array<{ label: string; message: string }>;
  notes: Array<{ label?: string; message: string }>;
  regenerated: boolean;
};

/** Mirrors api/src/ai/course-generation.ts's ReviewedCourse: a PROPOSAL for the Course Studio, never saved by the server. */
export type GeneratedCourse = {
  title: string;
  description: string;
  objectives: string[];
  sections: import('./course-content').CourseSection[];
  /** By content id: the quote the assistant gave, and whether it really is in the source document. Only for contents that quote the document. */
  sources: Record<string, { quote: string; verified: boolean }>;
  /** What the author must check: the assistant's own doubts and every quote that is not in the document. */
  ambiguities: string[];
  itemCount: number;
  sourceTruncated?: boolean;
  /** Deduced for the course card (a creation never asks for them). Absent when only questions were generated. */
  category?: string;
  difficulty?: GenerationLevel | null;
  durationMinutes?: number | null;
  quality?: GenerationQuality;
};

/** The stages the generator really goes through, in the order they are reported (api/src/ai/course-generation.service.ts). */
export type GenerationStep = 'reading' | 'writing' | 'checking' | 'fixing';
export type GenerationInput = { topic: string; audience: string; level: GenerationLevel; minutes: number };
type GenerationEvent = { type: 'step'; step: GenerationStep } | { type: 'result'; result: GeneratedCourse } | { type: 'error'; status: number; message: string };

export const GENERATION_STEP_LABEL: Record<GenerationStep, string> = {
  reading: 'Lecture du document',
  writing: 'Rédaction de la formation',
  checking: 'Contrôle de la qualité',
  fixing: 'Correction des points signalés',
};

/** "Générer avec l'IA": from a subject, a public, a level, a duration and, optionally, a document (PDF or text). The server answers as a stream: a
 * `step` event as each real stage starts, then the proposal. Rejects with the server's own message (quota, offer, a generation already running…). */
export async function generateCourse(input: GenerationInput, document: File | undefined, handlers: { onStep?: (step: GenerationStep) => void; signal?: AbortSignal } = {}): Promise<GeneratedCourse> {
  const body = new FormData();
  if (document) body.append('document', document);
  body.append('topic', input.topic);
  body.append('audience', input.audience);
  body.append('level', input.level);
  body.append('minutes', String(input.minutes));
  for await (const event of apiStream<GenerationEvent>('/ai/courses/generate', { method: 'POST', body, signal: handlers.signal })) {
    if (event.type === 'step') handlers.onStep?.(event.step);
    else if (event.type === 'result') return event.result;
    else throw new HttpError(event.message, event.status);
  }
  throw new Error('La génération a été interrompue avant la fin.');
}

/** Questions proposed from the course's own text. */
export function generateCourseQuiz(trainingId: string, count: number) {
  return apiFetch<GeneratedCourse>('/ai/courses/quiz', { method: 'POST', body: JSON.stringify({ trainingId, count }) });
}
