import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateBy, ValidateIf } from 'class-validator';
import { CONTACT_MAX } from './contacts';
import { sendingHoursError, type SendingHours } from '../common/sending-window';
import { isCountryCode, isTimeZone } from '../common/geo';

const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value);
export const ORGANIZATION_NAME_MAX = 120;

export class CreateOrganizationDto {
  @Transform(trimmed)
  @IsString({ message: 'Le nom de l’organisation doit être un texte.' })
  @MinLength(2, { message: 'Le nom de l’organisation doit contenir au moins 2 caractères.' })
  @MaxLength(ORGANIZATION_NAME_MAX, { message: `Le nom de l’organisation ne doit pas dépasser ${ORGANIZATION_NAME_MAX} caractères.` })
  name!: string;

  /** Optional: the modal pre-fills them (the browser's time zone); an organisation created without them keeps the FR / Europe/Paris defaults. */
  @IsOptional()
  @ValidateBy({ name: 'isCountryCode', validator: { validate: (v) => isCountryCode(v), defaultMessage: () => 'Pays inconnu : choisissez un pays de la liste.' } })
  country?: string;

  @IsOptional()
  @ValidateBy({ name: 'isTimeZone', validator: { validate: (v) => isTimeZone(v), defaultMessage: () => 'Fuseau horaire inconnu : choisissez un fuseau de la liste (ex. Europe/Paris).' } })
  timezone?: string;

  /** Another organisation of the creator (as OWNER or ADMIN) whose working preferences the new one inherits (organizations/organization-template.ts). */
  @IsOptional()
  @IsUUID('all', { message: 'Organisation modèle invalide.' })
  templateOrganizationId?: string;

  /** The client's own owner: invited by e-mail to the new organisation, with the OWNER role (the usual invitation: one-time link, 7 days). */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Adresse e-mail du propriétaire invalide.' })
  @MaxLength(255)
  ownerEmail?: string;
}

/**
 * What PATCH /organizations/me accepts: the organisation's identity (name), its location (country, time zone, sending hours) and
 * its contacts. The MFA policy has its own endpoint (PUT /organizations/me/security-policy, OWNER only): renaming the
 * organisation and changing its security policy are not the same decision. Sector and company size are no longer asked: they had
 * no effect for the organisation (the headcount is computed from its active employees). Everything optional: send only what
 * changed. Messages in French — they are shown as is under the field.
 */
export class UpdateOrganizationDto {
  @IsOptional()
  @Transform(trimmed)
  @IsString({ message: 'Le nom de l’organisation doit être un texte.' })
  @IsNotEmpty({ message: 'Le nom de l’organisation est obligatoire.' })
  @MinLength(2, { message: 'Le nom de l’organisation doit contenir au moins 2 caractères.' })
  @MaxLength(ORGANIZATION_NAME_MAX, { message: `Le nom de l’organisation ne doit pas dépasser ${ORGANIZATION_NAME_MAX} caractères.` })
  name?: string;

  @IsOptional()
  @ValidateBy({ name: 'isCountryCode', validator: { validate: (v) => isCountryCode(v), defaultMessage: () => 'Pays inconnu : choisissez un pays de la liste.' } })
  country?: string;

  @IsOptional()
  @ValidateBy({ name: 'isTimeZone', validator: { validate: (v) => isTimeZone(v), defaultMessage: () => 'Fuseau horaire inconnu : choisissez un fuseau de la liste (ex. Europe/Paris).' } })
  timezone?: string;

  /** When automatic reminders may leave (local working days and hours). */
  @IsOptional()
  @ValidateBy({ name: 'isSendingHours', validator: { validate: (v) => sendingHoursError(v) === null, defaultMessage: (args) => sendingHoursError(args?.value) ?? 'Heures d’envoi invalides.' } })
  sendingHours?: SendingHours;

  /** How employees reach the security team. `null` (or empty) removes it. */
  @IsOptional()
  @Transform(trimmed)
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsString({ message: 'Le contact sécurité doit être un texte.' })
  @MinLength(3, { message: 'Le contact sécurité doit contenir au moins 3 caractères.' })
  @MaxLength(CONTACT_MAX, { message: `Le contact sécurité ne doit pas dépasser ${CONTACT_MAX} caractères.` })
  securityContact?: string | null;

  /** The DPO / GDPR contact's e-mail. `null` (or empty) removes it. */
  @IsOptional()
  @Transform(trimmed)
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsEmail({}, { message: 'Le contact RGPD doit être une adresse e-mail valide (ex. dpo@entreprise.fr).' })
  @MaxLength(CONTACT_MAX, { message: `Le contact RGPD ne doit pas dépasser ${CONTACT_MAX} caractères.` })
  dpoContact?: string | null;
}

/**
 * Asking for the organisation's deletion is confirmed twice: by typing its name (no deletion "by reflex") and by the account's
 * own password (a session left open is not enough).
 */
export class RequestDeletionDto {
  @IsString({ message: 'Saisissez le nom de l’organisation.' })
  @MaxLength(300)
  confirmName!: string;

  @IsString({ message: 'Saisissez votre mot de passe.' })
  @MinLength(1, { message: 'Saisissez votre mot de passe.' })
  @MaxLength(200)
  password!: string;
}

/** The logo travels as a data URL (validated in `logo.ts`). No other field is accepted. */
export class SetLogoDto {
  @IsString()
  @MaxLength(150_000)
  dataUrl!: string;
}

/** The organisation-wide security policy (Paramètres → Sécurité). */
export class SecurityPolicyDto {
  @IsBoolean({ message: 'La politique MFA doit être vraie ou fausse.' })
  requireMfa!: boolean;
}
