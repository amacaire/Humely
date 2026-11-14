import { BadRequestException, Body, Controller, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { MAX_COURSE_IMAGE_BYTES, validateCourseImage } from '../training/course-image';
import { AiAssistantEnabledGuard } from './ai-assistant-enabled.guard';
import { validateBlockDocument } from '../common/template-compiler/block-schema';
import { TemplateGenerationService, type GenerationReferenceImage } from './template-generation.service';

const MAX_BRIEF_LENGTH = 2000;

// Same inline convention as trainings.controller.ts/admin-trainings.controller.ts: a multer memory-
// storage file never touches disk, so only `buffer` is ever read off it.
type UploadedImage = { buffer: Buffer };

function parseBriefRequest(body: { kind?: unknown; brief?: unknown }, opts: { requireBrief: boolean }): { kind: 'EMAIL' | 'LANDING_PAGE'; brief: string } {
  const brief = typeof body.brief === 'string' ? body.brief.trim() : '';
  if (opts.requireBrief && !brief) throw new BadRequestException('Une description est requise.');
  if (brief.length > MAX_BRIEF_LENGTH) throw new BadRequestException(`La description est trop longue (${MAX_BRIEF_LENGTH} caractères maximum).`);
  return { kind: body.kind === 'LANDING_PAGE' ? 'LANDING_PAGE' : 'EMAIL', brief };
}

function parseReferenceImage(image: UploadedImage | undefined): GenerationReferenceImage | undefined {
  if (!image?.buffer?.length) return undefined;
  const validation = validateCourseImage(image.buffer);
  if (!validation.ok) throw new BadRequestException(validation.error);
  return { mime: validation.mime, base64: image.buffer.toString('base64') };
}

/** "Générer avec l'IA" on an email/page template's own edit page (web/.../email-templates/[id]/page.tsx,
 * page-templates/[id]/page.tsx) — a real HTTP route hit directly by the browser, so the normal guards
 * apply exactly like any other endpoint (unlike a chat tool call, which runs inside the assistant's own
 * request handling and has to gate itself — see ai-permission.ts). */
@Controller('api/v1/ai/templates')
@UseGuards(JwtAuthGuard, PermissionsGuard, AiAssistantEnabledGuard)
export class TemplateGenerationController {
  constructor(private readonly generation: TemplateGenerationService) {}

  // Always multipart (even brief-only, image-less calls — see ai-assistant.ts's own generateTemplate):
  // one single content type for this route avoids the request ever being ambiguous between Express's
  // global JSON body parser and multer's multipart one.
  @Post('generate')
  @RequirePermissions('templates.create')
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: MAX_COURSE_IMAGE_BYTES } }))
  generate(@Body() body: { kind?: unknown; brief?: unknown }, @UploadedFile() image?: UploadedImage) {
    const referenceImage = parseReferenceImage(image);
    const { kind, brief } = parseBriefRequest(body, { requireBrief: !referenceImage });
    return this.generation.generate(kind, brief, referenceImage);
  }

  /**
   * "Améliorer avec l'assistant": a SUGGESTION for a document the person is editing — nothing is saved. The document comes from the
   * browser, so it is validated like any save before the model sees it, and the answer is validated again (template-proposal.ts).
   */
  @Post('suggest')
  @RequirePermissions('templates.view')
  async suggest(@Body() body: { kind?: unknown; instruction?: unknown; blocks?: unknown }) {
    const instruction = typeof body.instruction === 'string' ? body.instruction.trim() : '';
    if (!instruction) throw new BadRequestException('Dites ce que vous voulez améliorer.');
    if (instruction.length > 500) throw new BadRequestException('La consigne est trop longue (500 caractères maximum).');
    let doc;
    try {
      doc = validateBlockDocument(body.blocks);
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
    return this.generation.suggest(body.kind === 'EMAIL' ? 'EMAIL' : 'LANDING_PAGE', instruction, doc);
  }

  /** "Optimiser le prompt" — expands a short, rough brief into a detailed one for the person to review
   * before generating the actual template with it. Returns plain text, not a template. */
  @Post('optimize-brief')
  @RequirePermissions('templates.create')
  async optimizeBrief(@Body() body: { kind?: unknown; brief?: unknown }) {
    const { kind, brief } = parseBriefRequest(body, { requireBrief: true });
    return { brief: await this.generation.optimizeBrief(kind, brief) };
  }
}
