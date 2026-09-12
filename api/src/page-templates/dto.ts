import { IsBoolean, IsIn, IsOptional, IsString, MinLength } from 'class-validator';

export class CreatePageTemplateDto {
  @IsString()
  @MinLength(1)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsIn(['PLAINTEXT', 'HTML'])
  contentType!: 'PLAINTEXT' | 'HTML';

  @IsString()
  body!: string;
}

export class UpdatePageTemplateDto extends CreatePageTemplateDto {}

export class SetActiveDto {
  @IsBoolean()
  isActive!: boolean;
}
