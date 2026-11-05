import { Transform } from 'class-transformer';
import { IsEmail, IsInt, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { normalizeNamePart } from '../users/person-name';

export class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(1)
  password!: string;
}

export class ChangePasswordDto {
  @IsString()
  @MinLength(1)
  currentPassword!: string;

  @IsString()
  @MinLength(8, { message: 'Le mot de passe doit contenir au moins 8 caractères.' })
  newPassword!: string;
}

export class SignupDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8, { message: 'Le mot de passe doit contenir au moins 8 caractères.' })
  password!: string;

  // One field on the signup form: split into first name / last name (users/person-name.ts), each part then editable on its own.
  @Transform(({ value }) => normalizeNamePart(value))
  @IsString()
  @MinLength(1, { message: 'Votre nom est obligatoire.' })
  @MaxLength(200, { message: 'Votre nom ne peut pas dépasser 200 caractères.' })
  name!: string;

  @IsString()
  @MinLength(1)
  organizationName!: string;

  // Carried over from the /tarification calculator (?plan=&employees=&billing=) — see
  // auth/requested-plan.ts's own doc comment for why these are loosely typed rather than @IsIn-restricted:
  // a stray or tampered query parameter must never 400 the whole signup. sanitizeRequestedPlan() is the
  // real, strict gate; these decorators only reject a flatly wrong JSON type (e.g. an object where a
  // string belongs), never an unrecognized value.
  @IsOptional()
  @IsString()
  plan?: string;

  @IsOptional()
  @IsInt()
  employees?: number;

  @IsOptional()
  @IsString()
  billing?: string;

  // The visitor's browser time zone (Intl), so a new organisation does not start on Paris time by default. Loosely typed like
  // the plan fields above: an unknown value is ignored by the service (Europe/Paris), never a 400 that blocks the signup.
  @IsOptional()
  @IsString()
  timezone?: string;
}

export class SwitchOrganizationDto {
  // Shape-only check: the seeded "Humely Demo" organisation has the id 0000…0001, which is not an RFC-4122 versioned UUID
  // (so @IsUUID() rejected it and the switcher could never go back). Membership is verified server-side anyway.
  @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, { message: 'organizationId must be a UUID' })
  organizationId!: string;
}

export class MfaVerifyLoginDto {
  @IsString()
  @MinLength(1)
  mfaToken!: string;

  @IsString()
  @MinLength(1)
  code!: string;
}

export class MfaEnableDto {
  @IsString()
  @MinLength(1)
  code!: string;
}

export class MfaDisableDto {
  @IsString()
  @MinLength(1)
  password!: string;

  @IsString()
  @MinLength(1)
  code!: string;
}

export class MfaRegenerateBackupCodesDto {
  @IsString()
  @MinLength(1)
  password!: string;
}

/** "Mot de passe oublié": the address only — the answer is the same whether an account exists or not. */
export class ForgotPasswordDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsEmail({}, { message: 'Adresse e-mail invalide.' })
  @MaxLength(255)
  email!: string;
}

/** The one-time token from the e-mail link, and the new password (same rule as at signup). */
export class ResetPasswordDto {
  @IsString()
  @MinLength(20)
  @MaxLength(200)
  token!: string;

  @IsString()
  @MinLength(8, { message: 'Le mot de passe doit contenir au moins 8 caractères.' })
  @MaxLength(200, { message: 'Le mot de passe ne peut pas dépasser 200 caractères.' })
  password!: string;
}
