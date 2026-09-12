import { IsBoolean, IsIn, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateEmailTemplateDto {
  @IsString()
  @MinLength(1)
  name!: string;

  @IsString()
  @MinLength(1)
  subject!: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsIn(['PLAINTEXT', 'HTML'])
  contentType!: 'PLAINTEXT' | 'HTML';

  @IsString()
  body!: string;
}

export class UpdateEmailTemplateDto extends CreateEmailTemplateDto {}

export class SetActiveDto {
  @IsBoolean()
  isActive!: boolean;
}
