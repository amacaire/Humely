import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PARTNER_SCOPES } from './partner-keys';
import { WEBHOOK_EVENTS } from './partner-webhooks';

const ROLES = ['OWNER', 'ADMIN', 'ANALYST'] as const;

export class CreatePartnerOrganizationDto {
  @IsString() @MinLength(2, { message: 'Le nom doit comporter au moins 2 caractères.' }) @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(2) country?: string;
  @IsOptional() @IsString() @MaxLength(60) timezone?: string;
  @IsOptional() @IsUUID() templateOrganizationId?: string;
  @IsOptional() @IsEmail() @MaxLength(255) ownerEmail?: string;
}

export class PartnerInviteDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(25) @IsString({ each: true }) @MaxLength(255, { each: true }) emails!: string[];
  @IsIn(ROLES, { message: 'Rôle inconnu.' }) role!: (typeof ROLES)[number];
}

export class PartnerImportDto {
  @IsString() @MinLength(1, { message: 'Le CSV est vide.' }) @MaxLength(5_000_000) csv!: string;
}

export class CreateKeyDto {
  @IsString() @MinLength(1) @MaxLength(80) name!: string;
  @IsArray() @ArrayMinSize(1) @IsIn(PARTNER_SCOPES, { each: true, message: 'Autorisation inconnue.' }) scopes!: string[];
  @IsOptional() @IsInt() @Min(1) @Max(730) expiresInDays?: number;
}

export class CreateWebhookDto {
  @IsString() @MaxLength(2000) url!: string;
  @IsArray() @ArrayMinSize(1) @IsIn(WEBHOOK_EVENTS, { each: true, message: 'Événement inconnu.' }) events!: string[];
}

export class UpdateWebhookDto {
  @IsOptional() @IsBoolean() enabled?: boolean;
  @IsOptional() @IsArray() @ArrayMinSize(1) @IsIn(WEBHOOK_EVENTS, { each: true, message: 'Événement inconnu.' }) events?: string[];
}
