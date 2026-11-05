import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested } from 'class-validator';
import { COMMERCIAL_STATUSES, MAX_NOTE_LENGTH, MAX_TAGS, MAX_TAG_LENGTH } from './portfolio-rules';

/** The person's private note and tags about a client. What is absent is left as it is; the service cleans both (portfolio-rules.ts). */
export class PrivateMetaDto {
  @IsOptional()
  @IsString()
  @MaxLength(MAX_NOTE_LENGTH * 2, { message: `La note ne doit pas dépasser ${MAX_NOTE_LENGTH} caractères.` })
  note?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_TAGS * 3)
  @IsString({ each: true })
  @MaxLength(MAX_TAG_LENGTH * 3, { each: true })
  tags?: string[];

  /** The reseller's own commercial stage for the client; `null` clears it. */
  @IsOptional()
  @ValidateIf((o) => o.commercialStatus !== null)
  @IsIn(COMMERCIAL_STATUSES, { message: 'Statut commercial inconnu.' })
  commercialStatus?: string | null;

  @IsOptional()
  @IsBoolean()
  favorite?: boolean;
}

export class StatusDto {
  @IsIn(['ACTIVE', 'SUSPENDED', 'ARCHIVED'], { message: 'Statut inconnu.' })
  status!: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
}

const ROLES = ['OWNER', 'ADMIN', 'ANALYST'] as const;
const SECTIONS = ['SENDING_HOURS', 'TRAINING', 'LEAGUE'] as const;
const LIBRARY_TYPE_VALUES = ['SCENARIO', 'EMAIL_TEMPLATE', 'PAGE_TEMPLATE', 'COURSE'] as const;

/** The selection every grouped action starts from. The service cleans it again (well-formed ids, once each, at most 200): this only keeps the body sane. */
class SelectionDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'Sélectionnez au moins une organisation.' })
  @ArrayMaxSize(1000)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  organizationIds!: string[];

  /** A preview: the decision is run for each organisation, nothing is written, sent or recorded. */
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}

export class BulkInviteDto extends SelectionDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'Saisissez au moins une adresse e-mail.' })
  @ArrayMaxSize(25, { message: 'Au plus 25 adresses à la fois.' })
  @IsString({ each: true })
  @MaxLength(255, { each: true })
  emails!: string[];

  @IsIn(ROLES, { message: 'Rôle inconnu.' })
  role!: (typeof ROLES)[number];
}

export class BulkRemoveDto extends SelectionDto {
  @IsUUID()
  userId!: string;
}

export class BulkStatusDto extends SelectionDto {
  @IsIn(['ACTIVE', 'SUSPENDED', 'ARCHIVED'], { message: 'Statut inconnu.' })
  status!: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
}

export class BulkSettingsDto extends SelectionDto {
  @IsUUID()
  sourceOrganizationId!: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Choisissez au moins un réglage à appliquer.' })
  @IsIn(SECTIONS, { each: true, message: 'Réglage inconnu.' })
  sections!: Array<(typeof SECTIONS)[number]>;
}

/** The departure of a colleague: every client where the caller may end their access, or only these. */
export class OffboardDto {
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  organizationIds?: string[];
}

class LibraryItemDto {
  @IsIn(LIBRARY_TYPE_VALUES, { message: 'Type de contenu inconnu.' })
  type!: (typeof LIBRARY_TYPE_VALUES)[number];

  @IsUUID()
  id!: string;
}

export class LibraryPushDto extends SelectionDto {
  @IsUUID()
  sourceOrganizationId!: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Choisissez au moins un élément à pousser.' })
  @ArrayMaxSize(25, { message: 'Au plus 25 éléments à la fois.' })
  @ValidateNested({ each: true })
  @Type(() => LibraryItemDto)
  items!: LibraryItemDto[];
}

/** Which clients a consolidated report covers: the ones named, or (absent) every open client the caller may read. */
export class ReportScopeDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  ids?: string[];

  /** The clients carrying this private tag (a filter of what is shown, never a grant). */
  @IsOptional()
  @IsString()
  @MaxLength(30)
  tag?: string;
}

export class DigestDto {
  @IsBoolean()
  enabled!: boolean;
}


export class BrandDefaultDto {
  @IsOptional() @IsUUID() brandOrganizationId?: string | null;
  @IsOptional() @IsBoolean() applyToNewClients?: boolean;
}

export class BrandCabinetDto {
  @IsOptional() @IsString() @MaxLength(300) senderName?: string | null;
}

export class BulkBrandDto extends SelectionDto {
  /** The cabinet whose identity the clients wear; `null` takes it off. */
  @IsOptional() @IsUUID() brandOrganizationId?: string | null;
}

export class ActivateOfferDto {
  @IsInt() @Min(1) termsVersion!: number;
}

export class AlertRuleDto {
  @IsString() @MaxLength(24) kind!: string;
  @IsOptional() @IsInt() @Min(0) @Max(100) threshold?: number | null;
  @IsOptional() @IsString() @MaxLength(60) tag?: string | null;
}

export class AlertRuleToggleDto {
  @IsBoolean() enabled!: boolean;
}

export class DailyDto {
  @IsBoolean() enabled!: boolean;
}

export class AssistantDto {
  @IsString() @MinLength(1, { message: 'Posez une question.' }) @MaxLength(300) question!: string;
}

export class ShareDto {
  @IsOptional() @IsString() @MaxLength(300) label?: string;
  @IsOptional() @IsInt() @Min(1) @Max(180) days?: number;
  @IsOptional() @IsBoolean() includeBenchmark?: boolean;
}
