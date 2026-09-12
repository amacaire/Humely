import { IsArray, IsIn, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateScenarioDto {
  @IsString()
  @MinLength(1)
  name!: string;

  @IsString()
  @MinLength(1)
  category!: string;

  @IsOptional()
  @IsIn(['EASY', 'MEDIUM', 'HARD'])
  difficulty?: string;

  @IsString()
  @MinLength(1)
  subject!: string;

  @IsString()
  @MinLength(1)
  senderName!: string;

  @IsString()
  @MinLength(1)
  senderEmail!: string;

  @IsString()
  @MinLength(1)
  bodyHtml!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  redFlags?: string[];
}
