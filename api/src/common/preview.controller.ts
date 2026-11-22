import { BadRequestException, Body, Controller, ForbiddenException, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { eq } from 'drizzle-orm';
import { IsIn, IsObject, IsOptional, IsString, ValidateIf } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, loadEffectivePermissions } from '../auth/permissions.guard';
import { AuthorizedInHandler } from '../auth/require-permissions.decorator';
import { isAdminSession } from '../auth/admin-session';
import { DatabaseService } from '../db/database.service';
import { users } from '../db/schema';
import type { AuthenticatedUser } from '../tenant/tenant.service';
import { sanitizeTemplateHtmlAllowingStyle, escapeHtml } from './html-sanitizer';
import { compileEmailHtml } from './template-compiler/email-compiler';
import { validateBlockDocument } from './template-compiler/block-schema';
import { renderBlocksToEmailHtml, renderBlocksToLandingHtml } from './template-compiler/blocks-renderer';
import { renderTemplate, SAMPLE_TEMPLATE_VARIABLES } from './template-renderer';
import { wrapLandingDocument } from '../library/landing-css';

class PreviewDto {
  // Not required for a VISUAL preview (blocks have no PLAINTEXT/HTML distinction — always HTML).
  @ValidateIf((o) => o.editorMode !== 'VISUAL')
  @IsIn(['PLAINTEXT', 'HTML'])
  contentType?: 'PLAINTEXT' | 'HTML';

  @ValidateIf((o) => o.editorMode !== 'VISUAL')
  @IsString()
  body?: string;

  @IsOptional()
  @IsIn(['HTML', 'VISUAL'])
  editorMode?: 'HTML' | 'VISUAL';

  // Deep-validated by validateBlockDocument — see the identical note on CreatePageTemplateDto.
  @ValidateIf((o) => o.editorMode === 'VISUAL')
  @IsObject()
  blocks?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  subject?: string;

  // EMAIL is compiled through the exact same CSS-inlining pipeline used at send time
  // (common/template-compiler/) — otherwise a draft's preview could show a <style> block
  // rendering fine in the browser iframe while the real send (inlined, e-mail-client-safe)
  // looks different. LANDING_PAGE renders in a real browser (the served page itself), so its
  // <style> block is kept as-is, never inlined.
  @IsIn(['EMAIL', 'LANDING_PAGE'])
  templateKind!: 'EMAIL' | 'LANDING_PAGE';
}

/** Renders unsaved draft template content for the "Prévisualiser" button in the builder UIs — the
 * content never touches the database here, only sanitization + compilation + sample-variable
 * substitution, through the same functions used for a stored template and for a real send. */
@Controller('api/v1/templates/preview')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PreviewController {
  constructor(private readonly database: DatabaseService) {}

  /** Who may render drafts: a member who may see the templates, or the platform's own console (global scenarios), whose session has no
   * organisation permissions. It used to be any signed-in member (a "training only" role included). */
  private async assertAllowed(user: AuthenticatedUser | undefined) {
    if (!user) throw new ForbiddenException();
    if (isAdminSession(user)) {
      const [row] = await this.database.client.select({ isPlatformAdmin: users.isPlatformAdmin }).from(users).where(eq(users.id, user.sub));
      if (row?.isPlatformAdmin) return;
    }
    if (user.tenantId && (await loadEffectivePermissions(this.database, user.sub, user.tenantId)).includes('templates.view')) return;
    throw new ForbiddenException('Vous n’avez pas accès aux modèles.');
  }

  @Post()
  @AuthorizedInHandler('templates.view, or the platform console (no organisation permissions), decided in the handler')
  async preview(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: PreviewDto) {
    await this.assertAllowed(req.user);
    if (body.editorMode === 'VISUAL') {
      let html: string;
      try {
        const doc = validateBlockDocument(body.blocks);
        // The preview is shown in a sandboxed frame with no origin of its own, so an uploaded asset needs an absolute URL on this API.
        const ctx = { assetBase: process.env.API_URL ?? 'http://localhost:3001' };
        const raw = body.templateKind === 'EMAIL' ? compileEmailHtml(renderBlocksToEmailHtml(doc, ctx)) : renderBlocksToLandingHtml(doc, ctx);
        html = sanitizeTemplateHtmlAllowingStyle(raw);
      } catch (error) {
        throw new BadRequestException((error as Error).message);
      }
      return {
        html: renderTemplate(html, SAMPLE_TEMPLATE_VARIABLES),
        subject: body.subject ? renderTemplate(escapeHtml(body.subject), SAMPLE_TEMPLATE_VARIABLES) : undefined,
        sampleVariables: SAMPLE_TEMPLATE_VARIABLES,
      };
    }

    if (body.contentType !== 'HTML') {
      const rendered = renderTemplate(escapeHtml(body.body ?? '').replace(/\n/g, '<br/>'), SAMPLE_TEMPLATE_VARIABLES);
      return {
        html: rendered,
        subject: body.subject ? renderTemplate(escapeHtml(body.subject), SAMPLE_TEMPLATE_VARIABLES) : undefined,
        sampleVariables: SAMPLE_TEMPLATE_VARIABLES,
      };
    }

    let styleAware: string;
    try {
      styleAware = sanitizeTemplateHtmlAllowingStyle(body.body ?? '');
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
    const compiled = body.templateKind === 'EMAIL' ? compileEmailHtml(styleAware) : styleAware;
    const rendered = renderTemplate(compiled, SAMPLE_TEMPLATE_VARIABLES);
    return {
      // Humely library pages (`.hx-page`) are styled by a trusted stylesheet that the sanitizer cannot keep in the stored
      // body: add it here exactly as the real page does, so the preview and the thumbnails look like the served page.
      // Every other template is returned untouched.
      html: rendered.includes('hx-page') ? wrapLandingDocument({ title: 'Aperçu', body: rendered }) : rendered,
      subject: body.subject ? renderTemplate(escapeHtml(body.subject), SAMPLE_TEMPLATE_VARIABLES) : undefined,
      sampleVariables: SAMPLE_TEMPLATE_VARIABLES,
    };
  }
}
