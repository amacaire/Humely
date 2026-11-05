import { ArrayMaxSize, IsArray, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateGroupDto {
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Le nom du groupe est obligatoire.' })
  @MaxLength(120)
  name!: string;

  /** Optional: an automatic group — everyone of this department, kept up to date. Its members can't be edited by hand. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Indiquez le département du groupe automatique.' })
  @MaxLength(255)
  departmentRule?: string;

  /** Optional: the group is created WITH these people in one step (each must belong to the organisation). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5000)
  @IsString({ each: true })
  employeeIds?: string[];
}

export class RenameGroupDto {
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Le nom du groupe est obligatoire.' })
  @MaxLength(120)
  name!: string;
}

export class CreateDepartmentGroupsDto {
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  @MaxLength(255, { each: true })
  departments!: string[];
}
