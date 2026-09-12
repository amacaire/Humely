import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { sanitizeTemplateHtml, escapeHtml } from './html-sanitizer';
import { renderTemplate, SAMPLE_TEMPLATE_VARIABLES } from './template-renderer';

class PreviewDto {
  @IsIn(['PLAINTEXT', 'HTML'])
  contentType!: 'PLAINTEXT' | 'HTML';

  @IsString()
  body!: string;

  @IsOptional()
  @IsString()
  subject?: string;
}

/** Renders unsaved draft template content for the "Prévisualiser" button in the builder UIs — the
 * content never touches the database here, only sanitization + sample-variable substitution. */
@Controller('api/v1/templates/preview')
@UseGuards(JwtAuthGuard)
export class PreviewController {
  @Post()
  preview(@Body() body: PreviewDto) {
    const safeBody = body.contentType === 'HTML' ? sanitizeTemplateHtml(body.body) : escapeHtml(body.body).replace(/\n/g, '<br/>');
    return {
      html: renderTemplate(safeBody, SAMPLE_TEMPLATE_VARIABLES),
      subject: body.subject ? renderTemplate(escapeHtml(body.subject), SAMPLE_TEMPLATE_VARIABLES) : undefined,
      sampleVariables: SAMPLE_TEMPLATE_VARIABLES,
    };
  }
}
