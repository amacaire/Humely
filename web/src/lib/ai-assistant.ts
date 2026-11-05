import { apiFetch, apiStream, apiUpload } from './api';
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
