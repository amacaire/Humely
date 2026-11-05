import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { TEMPLATE_LANGUAGES } from '../common/template-languages';

export class CreateKnowledgeBaseArticleDto {
  @IsString()
  @MinLength(1)
  title!: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  summary?: string;

  @IsString()
  body!: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsIn(TEMPLATE_LANGUAGES)
  language?: string;
}

export class UpdateKnowledgeBaseArticleDto extends CreateKnowledgeBaseArticleDto {}

/** Admin-only: Humely staff author both the EMPLOYEE (security-tips library) and ADMIN
 * (product help center) audiences from the same platform-admin surface. */
export class AdminCreateKnowledgeBaseArticleDto extends CreateKnowledgeBaseArticleDto {
  @IsIn(['EMPLOYEE', 'ADMIN'])
  audience!: 'EMPLOYEE' | 'ADMIN';
}

export class AdminUpdateKnowledgeBaseArticleDto extends AdminCreateKnowledgeBaseArticleDto {}

/** A request for help from the help centre: the message only — who sends it comes from the session. `article`: the slug of
 * the article being read, if any, so the team knows where the person was stuck. */
export class HelpSupportRequestDto {
  @IsString()
  @MinLength(10, { message: 'Décrivez votre question en quelques mots (10 caractères au moins).' })
  @MaxLength(4000, { message: 'Message trop long (4000 caractères au plus).' })
  message!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  article?: string;
}

/** "Cet article vous a-t-il aidé ?" — yes or no, nothing else. */
export class HelpFeedbackDto {
  @IsBoolean()
  helpful!: boolean;
}
