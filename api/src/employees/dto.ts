import { Transform } from 'class-transformer';
import { IsArray, IsEmail, IsIn, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min, MinLength } from 'class-validator';

// Limits match the columns (employees.first_name/last_name varchar(120), email varchar(255)): anything longer is a clear 400,
// never a database error. Names are trimmed first, so a name made only of spaces is refused as empty.
export const MAX_NAME_LENGTH = 120;
export const MAX_EMAIL_LENGTH = 255;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const normalizeEmail = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);

export class CreateEmployeeDto {
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Adresse e-mail invalide.' })
  @MaxLength(MAX_EMAIL_LENGTH, { message: `L'adresse e-mail ne peut pas dépasser ${MAX_EMAIL_LENGTH} caractères.` })
  email!: string;

  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Le prénom est obligatoire.' })
  @MaxLength(MAX_NAME_LENGTH, { message: `Le prénom ne peut pas dépasser ${MAX_NAME_LENGTH} caractères.` })
  firstName!: string;

  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Le nom est obligatoire.' })
  @MaxLength(MAX_NAME_LENGTH, { message: `Le nom ne peut pas dépasser ${MAX_NAME_LENGTH} caractères.` })
  lastName!: string;

  /** Optional department; empty clears it. Refused on update for a person synced from the directory (the directory is the source). */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255, { message: 'Le département ne peut pas dépasser 255 caractères.' })
  department?: string;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  groupIds?: string[];
}

export class UpdateEmployeeDto {
  /** Correcting a typo in the address. Refused for a person synced from the directory (the directory is the source). */
  @IsOptional()
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Adresse e-mail invalide.' })
  @MaxLength(MAX_EMAIL_LENGTH, { message: `L'adresse e-mail ne peut pas dépasser ${MAX_EMAIL_LENGTH} caractères.` })
  email?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Le prénom est obligatoire.' })
  @MaxLength(MAX_NAME_LENGTH, { message: `Le prénom ne peut pas dépasser ${MAX_NAME_LENGTH} caractères.` })
  firstName?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Le nom est obligatoire.' })
  @MaxLength(MAX_NAME_LENGTH, { message: `Le nom ne peut pas dépasser ${MAX_NAME_LENGTH} caractères.` })
  lastName?: string;

  /** Optional department; empty clears it. Refused on update for a person synced from the directory (the directory is the source). */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255, { message: 'Le département ne peut pas dépasser 255 caractères.' })
  department?: string;

  @IsOptional()
  @IsIn(['ACTIVE', 'INACTIVE'])
  status?: 'ACTIVE' | 'INACTIVE';

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  groupIds?: string[];
}

export class ImportEmployeesDto {
  @IsString()
  @MinLength(1)
  csv!: string;

  /** The number of course assignments (invitations) the preview announced. When given, an import whose real effect differs is refused (409) before anything is written. */
  @IsOptional()
  @IsInt()
  @Min(0)
  expectedInvitations?: number;
}

export class BulkEmployeeIdsDto {
  @IsArray()
  @IsUUID('4', { each: true })
  employeeIds!: string[];
}

export class BulkSetStatusDto extends BulkEmployeeIdsDto {
  @IsIn(['ACTIVE', 'INACTIVE'])
  status!: 'ACTIVE' | 'INACTIVE';
}

export class BulkUpdateGroupsDto extends BulkEmployeeIdsDto {
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  addGroupIds?: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  removeGroupIds?: string[];
}
