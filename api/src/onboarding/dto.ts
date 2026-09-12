import { IsIn, IsOptional, IsString, MinLength } from 'class-validator';

export class UpdateOrganizationDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @IsOptional()
  @IsString()
  industry?: string;

  @IsOptional()
  @IsIn(['1-10', '11-50', '51-200', '201-500', '500+'])
  companySize?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsString()
  timezone?: string;
}

export class RegisterEmailDomainDto {
  @IsString()
  @MinLength(3)
  domain!: string;
}
