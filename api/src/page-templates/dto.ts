import { IsBoolean, IsIn, IsObject, IsOptional, IsString, MinLength, ValidateIf } from 'class-validator';
import { TEMPLATE_LANGUAGES } from '../common/template-languages';

export class CreatePageTemplateDto {
  @IsString()
  @MinLength(1)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsIn(['PLAINTEXT', 'HTML'])
  contentType!: 'PLAINTEXT' | 'HTML';

  // Required for HTML mode, ignored for VISUAL — a VISUAL template's body is always computed
  // server-side from `blocks` (see PageTemplatesService.sanitizeBody), never trusted from the
  // client, so there is no mass-assignment path to make a VISUAL template ship arbitrary raw HTML.
  @ValidateIf((o) => o.editorMode !== 'VISUAL')
  @IsString()
  body?: string;

  @IsOptional()
  @IsIn(['HTML', 'VISUAL'])
  editorMode?: 'HTML' | 'VISUAL';

  // Deep-validated in the service (validateBlockDocument) — a recursive, polymorphic shape that
  // doesn't map cleanly onto class-validator's decorators; this just checks it's an object at all.
  @ValidateIf((o) => o.editorMode === 'VISUAL')
  @IsObject()
  blocks?: Record<string, unknown>;

  /** Tenant-facing draft/active toggle, distinct from the platform-admin isActive endpoint
   * which governs whether a *system* template is offered to organizations at all. */
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsIn(TEMPLATE_LANGUAGES)
  language?: string;
}

export class UpdatePageTemplateDto extends CreatePageTemplateDto {}

export class SetActiveDto {
  @IsBoolean()
  isActive!: boolean;
}

export class TranslateTemplateDto {
  @IsIn(TEMPLATE_LANGUAGES)
  language!: string;
}
