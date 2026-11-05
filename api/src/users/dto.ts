import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsEmail, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { MAX_INVITATIONS_PER_BATCH } from './invitations';
import { NAME_PART_MAX, normalizeNamePart } from './person-name';

const ROLES = ['OWNER', 'ADMIN', 'ANALYST'] as const;

export class UpdateUserDto {
  @IsOptional()
  @Transform(({ value }) => normalizeNamePart(value))
  @IsString()
  @MinLength(1, { message: 'Le prénom est obligatoire.' })
  @MaxLength(NAME_PART_MAX, { message: `Le prénom ne peut pas dépasser ${NAME_PART_MAX} caractères.` })
  firstName?: string;

  @IsOptional()
  @Transform(({ value }) => normalizeNamePart(value))
  @IsString()
  @MaxLength(NAME_PART_MAX, { message: `Le nom ne peut pas dépasser ${NAME_PART_MAX} caractères.` })
  lastName?: string;

  @IsOptional()
  @IsIn(ROLES)
  role?: (typeof ROLES)[number];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permissionGrants?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permissionRevokes?: string[];

  @IsOptional()
  @ValidateIf((o) => o.customRoleId !== null)
  @IsUUID()
  customRoleId?: string | null;

  // Group-scoped access (docs/audits/permissions-audit.md §J action #17) — `null` = unrestricted.
  @IsOptional()
  @ValidateIf((o) => o.scopedGroupIds !== null)
  @IsArray()
  @IsUUID('all', { each: true })
  scopedGroupIds?: string[] | null;
}

export class SetDistributorAccessDto {
  @IsBoolean()
  canDistribute!: boolean;
}

export class SetMultiTenantAccessDto {
  @IsBoolean()
  canCreateOrganizations!: boolean;
}

/** Correcting a member's sign-in address (a typo at creation, a change of domain). `password` is the ACTOR's own: re-typed so
 * an unattended session cannot redirect someone's account. No other field. */
export class ChangeUserEmailDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Adresse e-mail invalide.' })
  @MaxLength(255, { message: 'Adresse e-mail trop longue.' })
  email!: string;

  @IsString()
  @MinLength(1, { message: 'Votre mot de passe est requis.' })
  password!: string;
}

/**
 * Invite one or several people with the SAME access. Addresses are validated one by one by the service (a bad one never blocks the
 * others), the access by the same rules as editing a member (UsersService.prepareAccessGrant). No password: the person chooses it
 * themselves from the link.
 */
export class CreateInvitationsDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'Saisissez au moins une adresse e-mail.' })
  @ArrayMaxSize(MAX_INVITATIONS_PER_BATCH, { message: `Au plus ${MAX_INVITATIONS_PER_BATCH} invitations à la fois.` })
  @IsString({ each: true })
  @MaxLength(255, { each: true })
  emails!: string[];

  @IsIn(ROLES)
  role!: (typeof ROLES)[number];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permissionGrants?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permissionRevokes?: string[];

  @IsOptional()
  @ValidateIf((o) => o.customRoleId !== null)
  @IsUUID()
  customRoleId?: string | null;

  @IsOptional()
  @ValidateIf((o) => o.scopedGroupIds !== null)
  @IsArray()
  @IsUUID('all', { each: true })
  scopedGroupIds?: string[] | null;
}

/** Accepting from the e-mail link. A new account gives its name and picks a password; an existing account types its usual password to
 * confirm it is theirs (no name needed — it is already on the account). */
export class AcceptInvitationDto {
  @IsOptional()
  @Transform(({ value }) => normalizeNamePart(value))
  @IsString()
  @MaxLength(NAME_PART_MAX, { message: `Le prénom ne peut pas dépasser ${NAME_PART_MAX} caractères.` })
  firstName?: string;

  @IsOptional()
  @Transform(({ value }) => normalizeNamePart(value))
  @IsString()
  @MaxLength(NAME_PART_MAX, { message: `Le nom ne peut pas dépasser ${NAME_PART_MAX} caractères.` })
  lastName?: string;

  @IsString()
  @MinLength(8, { message: 'Le mot de passe doit contenir au moins 8 caractères.' })
  @MaxLength(200, { message: 'Le mot de passe ne peut pas dépasser 200 caractères.' })
  password!: string;
}
