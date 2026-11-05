import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { CLIENT_EVENT_TYPES } from './learning.service';

/** Public endpoints: whitelisted, bounded fields only (the global ValidationPipe rejects anything else). */
export class LearningEventDto {
  @IsIn([...CLIENT_EVENT_TYPES])
  type!: (typeof CLIENT_EVENT_TYPES)[number];

  /** The language being read when the person starts: the session (explanations of the quiz) follows it. */
  @IsOptional()
  @IsIn(['fr', 'en'])
  locale?: 'fr' | 'en';

  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9_:.-]{1,60}$/)
  flagId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50)
  found?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50)
  total?: number;
}

export class QuizAnswerDto {
  @IsString()
  @MaxLength(40)
  @Matches(/^[A-Za-z0-9_-]+$/)
  questionId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(9, { each: true })
  answers!: number[];
}
