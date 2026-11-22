import { IsBoolean, IsIn, IsObject, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { TEMPLATE_LANGUAGES } from '../common/template-languages';

export class CreatePageTemplateDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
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

export class UpdatePageTemplateDto extends CreatePageTemplateDto {
  /** The `updatedAt` the editor last saw: when the template has changed since, the save is refused (409 TEMPLATE_CONFLICT) instead of overwriting. */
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


/** The page a visitor reaches after submitting this one (a second system page), or null to make this a single-page journey again. */
export class SetNextPageDto {
  @ValidateIf((o) => o.nextPageTemplateId !== null)
  @IsUUID()
  nextPageTemplateId!: string | null;
}
