import { ArrayMaxSize, IsArray, IsBoolean, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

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
