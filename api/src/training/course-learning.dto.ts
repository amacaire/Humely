import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';

export class AssignTrainingDto {
  @IsUUID()
  trainingId!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  employeeIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  groupIds?: string[];

  /** Every active person of the organization (resolved on the server — no need to send thousands of ids). */
  @IsOptional()
  @IsBoolean()
  allEmployees?: boolean;

  /** Send each new person their personal link by e-mail (default: yes). */
  @IsOptional()
  @IsBoolean()
  sendEmail?: boolean;

  /** Optional deadline, as a calendar day (`YYYY-MM-DD`): it ends at the very end of that day in the organization's time zone. */
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'L’échéance doit être une date au format AAAA-MM-JJ.' })
  dueDate?: string;
}

/** A reminder to the unfinished courses of these people (`dryRun`: count what would happen, send nothing). */
export class RemindEmployeesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  employeeIds!: string[];

  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}

export class EmailPreviewDto {
  @IsUUID()
  trainingId!: string;
}

/** Only ever ids: which options were picked for which question. No free text is accepted anywhere in the learner API. */
export class CourseAnswerDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  questionId!: string;

  @IsArray()
  @ArrayMaxSize(6)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  optionIds!: string[];
}

/** Which content the learner just opened (an id, nothing else) — so an unfinished attempt tells where people stop. */
export class CourseProgressDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  itemId!: string;
}

/** The only thing a learner sends to confirm a commitment: which one. Identity, version, wording and time are all set by the server. */
export class CourseAcknowledgeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  itemId!: string;
}
