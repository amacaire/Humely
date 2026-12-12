import { ArrayMaxSize, IsArray, IsString, Matches, MaxLength, MinLength } from 'class-validator';

// The column is varchar(120): a longer name used to reach the database and come back as a 500.

export class CreateCustomRoleDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  @Matches(/\S/, { message: 'Le nom du rôle ne peut pas être vide.' })
  name!: string;

  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  permissions!: string[];
}

export class UpdateCustomRoleDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  @Matches(/\S/, { message: 'Le nom du rôle ne peut pas être vide.' })
  name!: string;

  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  permissions!: string[];
}
