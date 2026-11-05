import { IsBoolean, IsEmail, IsIn, IsObject, IsOptional, IsString, MinLength, ValidateIf } from 'class-validator';
import { TEMPLATE_LANGUAGES } from '../common/template-languages';

export class CreateEmailTemplateDto {
  @IsString()
  @MinLength(1)
  name!: string;

  @IsString()
  @MinLength(1)
  subject!: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsIn(['PLAINTEXT', 'HTML'])
  contentType!: 'PLAINTEXT' | 'HTML';

  // Required for HTML mode, ignored for VISUAL — see the identical note on CreatePageTemplateDto.
  @ValidateIf((o) => o.editorMode !== 'VISUAL')
  @IsString()
  body?: string;

  @IsOptional()
  @IsIn(['HTML', 'VISUAL'])
  editorMode?: 'HTML' | 'VISUAL';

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

export class UpdateEmailTemplateDto extends CreateEmailTemplateDto {}

export class SetActiveDto {
  @IsBoolean()
  isActive!: boolean;
}

export class TranslateTemplateDto {
  @IsIn(TEMPLATE_LANGUAGES)
  language!: string;
}

export class SendTemplateTestDto {
  @IsEmail()
  to!: string;
}
