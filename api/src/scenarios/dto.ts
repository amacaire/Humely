import { IsArray, IsBoolean, IsIn, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'] as const;

/** Deliberately not enforced against category (free text, matching the existing data and the
 * existing scenarios.category column) — this list is offered to the UI as suggested presets only. */
export const SUGGESTED_CATEGORIES = [
  'GENERAL', 'IT', 'MICROSOFT_365', 'FINANCE', 'RH', 'DIRECTION',
  'LIVRAISON', 'FACTURATION', 'COLLABORATION', 'URGENCY', 'SOCIAL_ENGINEERING',
];

export const OBJECTIVES = [
  'IDENTIFY_SUSPICIOUS_LINK',
  'VERIFY_SENDER',
  'REPORT_SUSPICIOUS_EMAIL',
  'RESIST_URGENCY',
  'VERIFY_ATTACHMENT',
  'VERIFY_PAYMENT_REQUEST',
] as const;

/** Only EMAIL is accepted today — the column and this list exist so SMS/QR/VOICE can be added
 * later without a migration, not because they're implemented. */
export const CHANNELS = ['EMAIL'] as const;

export class CreateScenarioDto {
  @IsString()
  @MinLength(1)
  name!: string;

  @IsString()
  @MinLength(1)
  category!: string;

  @IsOptional()
  @IsIn(DIFFICULTIES)
  difficulty?: string;

  @IsOptional()
  @IsIn(OBJECTIVES)
  objective?: string;

  @IsOptional()
  @IsIn(CHANNELS)
  channel?: string;

  @IsOptional()
  @IsString()
  language?: string;

  @IsOptional()
  @IsUUID()
  trainingId?: string;

  @IsOptional()
  @IsBoolean()
  isRecommended?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  // Either an emailTemplateId (subject/bodyHtml are then sourced from that template) or an inline
  // subject+bodyHtml must be provided — enforced in ScenariosService, not here, since the rule is
  // "one of two pairs", which class-validator can't express declaratively.
  @IsOptional()
  @IsString()
  @MinLength(1)
  subject?: string;

  @IsString()
  @MinLength(1)
  senderName!: string;

  @IsString()
  @MinLength(1)
  senderEmail!: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  bodyHtml?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  redFlags?: string[];

  /** Couples this scenario to an e-mail template (/admin/email-templates or the tenant's own) —
   * its subject+body are copied in as the scenario's sendable content at save time. */
  @IsOptional()
  @IsUUID()
  emailTemplateId?: string;

  /** Couples this scenario to a landing page template (/admin/page-templates or the tenant's
   * own) — shown to a recipient who clicks through, inherited by a campaign created from this
   * scenario unless that campaign explicitly overrides it. */
  @IsOptional()
  @IsUUID()
  landingPageTemplateId?: string;
}

/** Metadata only — never the send content (subject/sender/body/redFlags), which is versioned and
 * edited through the version endpoints instead. Safe to apply regardless of publish status: none
 * of these fields change what a past campaign already sent. */
export class UpdateScenarioMetadataDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  category?: string;

  @IsOptional()
  @IsIn(DIFFICULTIES)
  difficulty?: string;

  @IsOptional()
  @IsIn(OBJECTIVES)
  objective?: string;

  @IsOptional()
  @IsUUID()
  trainingId?: string;

  @IsOptional()
  @IsBoolean()
  isRecommended?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

/** The send content — only ever applied to a DRAFT version, never to a PUBLISHED one. */
export class UpdateScenarioContentDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  subject?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  senderName?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  senderEmail?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  bodyHtml?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  redFlags?: string[];

  @IsOptional()
  @IsUUID()
  emailTemplateId?: string;

  @IsOptional()
  @IsUUID()
  landingPageTemplateId?: string;
}
