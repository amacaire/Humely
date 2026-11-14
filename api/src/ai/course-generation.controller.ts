import { BadRequestException, Body, Controller, HttpException, Post, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { FeatureGuard, RequireFeature } from '../commercial/feature.guard';
import { ModuleGuard } from '../modules/module.guard';
import { RequireModule } from '../modules/product-modules';
import { AuthenticatedUser, TenantService } from '../tenant/tenant.service';
import { AiAssistantEnabledGuard } from './ai-assistant-enabled.guard';
import { MAX_BRIEF_CHARS, MAX_SOURCE_FILE_BYTES } from './course-generation';
import { MAX_AUDIENCE_CHARS } from './course-prompts';
import { CourseGenerationService } from './course-generation.service';

type AuthedRequest = Request & { user?: AuthenticatedUser };

/**
 * "Générer avec l'IA" in the Course Studio. A real HTTP route, so the usual guards apply, in this order: session, permission, product module, offer, and
 * last the AI guard (the organisation's switch and one unit of quota — reserved only once everything else passed, so a refusal costs nothing). The
 * answer is a proposal: nothing here writes to a course, and nothing is ever published.
 */
@Controller('api/v1/ai/courses')
@UseGuards(JwtAuthGuard, PermissionsGuard, ModuleGuard, FeatureGuard, AiAssistantEnabledGuard)
@RequireModule('TRAINING')
@RequireFeature('course.studio')
export class CourseGenerationController {
  constructor(
    private readonly generation: CourseGenerationService,
    private readonly tenantService: TenantService,
  ) {}

  // Always multipart, like the template generator: one content type for the route (an optional `document` file next to the text fields). The answer is a
  // stream of `data: {json}` events (the chat assistant's own framing), one per event — `{type:"step"}` as each real stage starts, then `{type:"result"}` or `{type:"error"}` — so the page shows only
  // what is really happening. Everything that can be refused (permission, offer, quota, a second run, a bad field) is refused BEFORE the stream starts,
  // as an ordinary HTTP error.
  @Post('generate')
  @RequirePermissions('training.create')
  @UseInterceptors(FileInterceptor('document', { limits: { fileSize: MAX_SOURCE_FILE_BYTES } }))
  async generate(@Req() req: AuthedRequest, @Res() res: Response, @Body() body: { topic?: unknown; audience?: unknown; level?: unknown; minutes?: unknown }, @UploadedFile() document?: { buffer: Buffer }) {
    const topic = typeof body.topic === 'string' ? body.topic.trim() : '';
    if (topic.length > MAX_BRIEF_CHARS) throw new BadRequestException(`La description est trop longue (${MAX_BRIEF_CHARS} caractères maximum).`);
    if (typeof body.audience === 'string' && body.audience.trim().length > MAX_AUDIENCE_CHARS) throw new BadRequestException(`Le public visé est trop long (${MAX_AUDIENCE_CHARS} caractères maximum).`);
    if (!topic && !document) throw new BadRequestException('Décrivez le sujet de la formation ou importez un document.');
    const minutes = typeof body.minutes === 'string' && body.minutes.trim() !== '' ? Number(body.minutes) : undefined;
    const release = this.generation.acquire(this.tenantService.requireTenantId(req.user));

    const abort = new AbortController();
    res.on('close', () => { if (!res.writableEnded) abort.abort(); });
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    const send = (event: unknown) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`); };
    try {
      const result = await this.generation.generate({ topic, audience: body.audience, level: body.level, minutes }, document?.buffer, (step) => send({ type: 'step', step }), abort.signal);
      send({ type: 'result', result });
    } catch (cause) {
      const status = cause instanceof HttpException ? cause.getStatus() : 500;
      const response = cause instanceof HttpException ? cause.getResponse() : null;
      const message = typeof response === 'string' ? response : (response as { message?: unknown } | null)?.message;
      send({ type: 'error', status, message: typeof message === 'string' ? message : 'L’assistant a rencontré une erreur. Réessayez.' });
    } finally {
      release();
      res.end();
    }
  }

  @Post('quiz')
  @RequirePermissions('training.edit')
  quiz(@Req() req: AuthedRequest, @Body() body: { trainingId?: unknown; count?: unknown }) {
    if (typeof body.trainingId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.trainingId)) throw new BadRequestException('Formation inconnue.');
    return this.generation.quiz(this.tenantService.requireTenantId(req.user), body.trainingId, typeof body.count === 'number' ? body.count : 5);
  }
}
