import { IsBoolean, IsEmail, IsIn, IsObject, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { TEMPLATE_LANGUAGES } from '../common/template-languages';

export class CreateEmailTemplateDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  subject!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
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

export class UpdateEmailTemplateDto extends CreateEmailTemplateDto {
  /** See UpdatePageTemplateDto.baseUpdatedAt. */
  @IsOptional()
  @IsString()
  baseUpdatedAt?: string;
}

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

/** The unsaved draft the Studio previews or sends as a test. The document is validated in depth by validateBlockDocument. */
export class PreviewMessageDto {
  @IsObject()
  blocks!: Record<string, unknown>;

  @IsString()
  @MaxLength(255)
  subject!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  language?: string;
}

export class SendStudioTestDto extends PreviewMessageDto {
  @IsEmail()
  to!: string;
}
