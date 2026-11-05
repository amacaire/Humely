import { IsArray, IsString, MinLength } from 'class-validator';

export class CreateCustomRoleDto {
  @IsString()
  @MinLength(1)
  name!: string;

  @IsArray()
  @IsString({ each: true })
  permissions!: string[];
}

export class UpdateCustomRoleDto {
  @IsString()
  @MinLength(1)
  name!: string;

  @IsArray()
  @IsString({ each: true })
  permissions!: string[];
}
