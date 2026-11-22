import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { NAME_PART_MAX, normalizeNamePart } from '../users/person-name';

/** Only what the USER themselves may change about their own account — never role, permissions,
 * organization membership or email (no verification flow exists yet for an email change; see
 * docs/architecture/settings.md). class-validator + `forbidNonWhitelisted` (main.ts) reject any
 * other field outright, so this is also the mass-assignment boundary: a body carrying `role`,
 * `organizationId` or `isPlatformAdmin` is a 400, never silently ignored-then-trusted. Split into
 * firstName/lastName (not a single `name`) so the profile page can edit either independently —
 * `users.name` itself stays one column (see MeService.updateProfile for how the two merge into it),
 * the same convention UsersService.update already uses for editing someone else's name. */
export class UpdateMeDto {
  // Trimmed and inner spaces collapsed BEFORE validation: "   " is an empty first name (refused), never a blank that would
  // shift the last name into its place.
  @IsOptional()
  @Transform(({ value }) => normalizeNamePart(value))
  @IsString()
  @MinLength(1, { message: 'Le prénom est obligatoire.' })
  @MaxLength(NAME_PART_MAX, { message: `Le prénom ne peut pas dépasser ${NAME_PART_MAX} caractères.` })
  firstName?: string;

  // May be empty: a single-name person exists, and nothing in the product needs a last name.
  @IsOptional()
  @Transform(({ value }) => normalizeNamePart(value))
  @IsString()
  @MaxLength(NAME_PART_MAX, { message: `Le nom ne peut pas dépasser ${NAME_PART_MAX} caractères.` })
  lastName?: string;
}

/** The avatar travels as a data URL (validated in common/small-image.ts). No other field is accepted. */
export class SetAvatarDto {
  @IsString()
  @MaxLength(150_000)
  dataUrl!: string;
}

const THEMES = ['SYSTEM', 'LIGHT', 'DARK'] as const;

export const UI_LANGUAGES = ['fr', 'en'] as const;

/** The theme and the interface language. No personal time zone: dates follow the organisation's. */
export class UpdateMyPreferencesDto {
  @IsOptional()
  @IsIn(THEMES)
  theme?: (typeof THEMES)[number];

  @IsOptional()
  @IsIn(UI_LANGUAGES)
  language?: (typeof UI_LANGUAGES)[number];
}

export class UpdateMyNotificationPreferencesDto {
  @IsOptional()
  @IsBoolean()
  campaignCompleted?: boolean;

  @IsOptional()
  @IsBoolean()
  realPhishingReport?: boolean;

  @IsOptional()
  @IsBoolean()
  programApprovalNeeded?: boolean;
}

/** The guided tour's progress. The step is an opaque id chosen by the interface (the steps depend on permissions and modules, so
 * the server cannot list them): only its shape is checked. `restart` is the one way to leave COMPLETED, so that a stale tab
 * saving a step cannot reopen a tour finished elsewhere. */
export class SaveMyTourDto {
  @IsIn(['IN_PROGRESS', 'COMPLETED', 'DISMISSED'])
  status!: 'IN_PROGRESS' | 'COMPLETED' | 'DISMISSED';

  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9-]{1,40}$/, { message: 'Étape invalide.' })
  stepId?: string;

  @IsOptional()
  @IsBoolean()
  restart?: boolean;
}
