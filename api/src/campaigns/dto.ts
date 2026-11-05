import { IsArray, IsBoolean, IsDateString, IsEmail, IsIn, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export const OBJECTIVES = ['REDUCE_CLICKS', 'IMPROVE_REPORTING', 'TEST_TEAM', 'RAISE_AWARENESS'] as const;

export class CreateCampaignDto {
  @IsString()
  @MinLength(1)
  name!: string;

  @IsIn(OBJECTIVES)
  objective!: (typeof OBJECTIVES)[number];

  /** Optional: a "fully custom" campaign (Option A in the wizard) supplies its own email/landing
   * templates instead and needs no scenario at all — see CampaignsService.create for the rule
   * that at least one of scenarioId/emailTemplateId must be present. */
  @IsOptional()
  @IsUUID()
  scenarioId?: string;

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

  /** When true, the PDF report is e-mailed to reportRecipients as soon as this campaign reaches COMPLETED — see
   * CampaignsService.markCompleted / CampaignReportMailerService. */
  @IsOptional()
  @IsBoolean()
  sendReportEmail?: boolean;

  @IsOptional()
  @IsArray()
  @IsEmail({}, { each: true })
  reportRecipients?: string[];
}
