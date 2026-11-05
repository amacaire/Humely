import { BadRequestException, Controller, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedUser, TenantService } from '../tenant/tenant.service';
import { AiAssistantEnabledGuard } from './ai-assistant-enabled.guard';
import { AiAssistantService, type AssistantMessage } from './ai-assistant.service';

type AuthedRequest = Request & { user?: AuthenticatedUser };

const MAX_MESSAGES = 40;
const MAX_MESSAGE_LENGTH = 8000;

/** Validates the client-held conversation history by hand (same convention as
 * TrainingSettingsController's free-form settings bodies: `Record<string, unknown>`, never a
 * class-validator DTO here) rather than trusting it — this is the one request body in the app a
 * person's browser fully controls the shape of across many turns. */
function parseHistory(body: unknown): AssistantMessage[] {
  if (typeof body !== 'object' || body === null || !Array.isArray((body as { messages?: unknown }).messages)) {
    throw new BadRequestException('Un tableau "messages" est requis.');
  }
  const raw = (body as { messages: unknown[] }).messages;
  if (raw.length === 0 || raw.length > MAX_MESSAGES) {
    throw new BadRequestException(`"messages" doit contenir entre 1 et ${MAX_MESSAGES} entrées.`);
  }
  return raw.map((entry, index) => {
    if (typeof entry !== 'object' || entry === null) throw new BadRequestException(`messages[${index}] invalide.`);
    const { role, content } = entry as { role?: unknown; content?: unknown };
    if (role !== 'user' && role !== 'assistant') throw new BadRequestException(`messages[${index}].role doit être "user" ou "assistant".`);
    if (typeof content !== 'string' || content.trim().length === 0 || content.length > MAX_MESSAGE_LENGTH) {
      throw new BadRequestException(`messages[${index}].content invalide (texte non vide, ${MAX_MESSAGE_LENGTH} caractères maximum).`);
    }
    return { role, content };
  });
}

/**
 * "Assistant Humely", streamed. Chunked `fetch()` over a plain POST rather than `@Sse()`/EventSource:
 * this app authenticates with a Bearer token from localStorage (web/src/lib/api.ts), never a cookie,
 * and the browser's native EventSource cannot attach an Authorization header — so `@Sse()` would force
 * either the token into a query string (logged, visible far longer than a header) or a cookie-auth
 * rewrite of the whole app. The wire format below (`data: {...}\n\n` lines) is borrowed purely as a
 * well-understood framing, not the EventSource API.
 */
@Controller('api/v1/ai')
@UseGuards(JwtAuthGuard, AiAssistantEnabledGuard)
export class AiAssistantController {
  constructor(
    private readonly assistant: AiAssistantService,
    private readonly tenant: TenantService,
  ) {}

  @Post('assistant/message')
  async message(@Req() req: AuthedRequest, @Res() res: Response): Promise<void> {
    const organizationId = this.tenant.requireTenantId(req.user);
    const history = parseHistory(req.body);

    res.set('Content-Type', 'text/event-stream; charset=utf-8');
    res.set('Cache-Control', 'no-cache');
    res.set('X-Accel-Buffering', 'no');
    res.flushHeaders();

    try {
      for await (const event of this.assistant.respond({ organizationId, authUser: req.user! }, history)) {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      }
    } catch (cause) {
      res.write(`data: ${JSON.stringify({ type: 'error', message: 'Une erreur inattendue est survenue.' })}\n\n`);
      throw cause;
    } finally {
      res.end();
    }
  }
}
