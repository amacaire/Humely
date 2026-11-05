import type OpenAI from 'openai';
import type { AuthenticatedUser } from '../tenant/tenant.service';

/** What every tool handler gets to work with — always the organization resolved server-side from the
 * authenticated session, never one the model could supply. */
export interface ToolContext {
  organizationId: string;
  authUser: AuthenticatedUser;
}

/** A single assistant capability: the OpenAI-shaped function-tool definition the model sees (the
 * assistant talks to a Claude model through OpenRouter's OpenAI-compatible API, not the native
 * Anthropic Messages API — see ai-assistant.service.ts), plus the handler that actually runs it. Tool
 * execution happens outside any HTTP guard (it's a model tool-call turn, not a request a NestJS guard
 * ever sees), so every handler that touches privileged data must gate itself — see
 * ai-permission.ts#requirePermission and modules.service.ts#assertEnabled. */
export interface AiTool {
  readonly definition: OpenAI.Chat.Completions.ChatCompletionFunctionTool;
  execute(ctx: ToolContext, input: Record<string, unknown>): Promise<unknown>;
}
