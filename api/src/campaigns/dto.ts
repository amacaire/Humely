import { IsArray, IsDateString, IsIn, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

const OBJECTIVES = ['REDUCE_CLICKS', 'IMPROVE_REPORTING', 'TEST_TEAM', 'RAISE_AWARENESS'] as const;

export class CreateCampaignDto {
  @IsString()
  @MinLength(1)
  name!: string;

  @IsIn(OBJECTIVES)
  objective!: (typeof OBJECTIVES)[number];

  @IsUUID()
  scenarioId!: string;

  @IsOptional()
  @IsUUID()
  trainingId?: string;

  @IsOptional()
  @IsUUID()
  emailTemplateId?: string;

  @IsOptional()
  @IsUUID()
  landingPageTemplateId?: string;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  employeeIds?: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  groupIds?: string[];

  @IsOptional()
  @IsDateString()
  scheduledAt?: string;
}
