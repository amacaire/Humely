import { IsArray, IsBoolean, IsDateString, IsEmail, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateBy } from 'class-validator';
import { isTimeZone } from '../common/geo';

const IANA_TIME_ZONE = ValidateBy({ name: 'isTimeZone', validator: { validate: (v) => isTimeZone(v), defaultMessage: () => 'Fuseau horaire inconnu (ex. Europe/Paris).' } });
import { OBJECTIVES } from '../campaigns/dto';

const FREQUENCIES = ['WEEKLY', 'BIWEEKLY', 'MONTHLY', 'QUARTERLY'] as const;
const AUDIENCE_TYPES = ['ALL_EMPLOYEES', 'GROUP', 'SELECTION'] as const;
const TRAINING_STRATEGIES = ['AFTER_INTERACTION', 'ALWAYS', 'NONE'] as const;
const MODES = ['MANUAL_APPROVAL', 'AUTOMATIC'] as const;
const KINDS = ['SIMULATION', 'TRAINING'] as const;
const SELECTION_STRATEGIES = ['FIXED', 'ROTATION', 'RANDOM'] as const;
const POOL_MODES = ['MANUAL', 'AUTO'] as const;
const REMINDER_DAYS = [3, 7, 14, 30] as const;
const DEADLINE_DAYS = [7, 14, 30] as const;

export class CreateAwarenessProgramDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  /** SIMULATION (default): each cycle launches a phishing campaign. TRAINING: each cycle assigns courses only. */
  @IsOptional()
  @IsIn(KINDS)
  kind?: (typeof KINDS)[number];

  @IsOptional()
  @IsIn(OBJECTIVES)
  objective?: (typeof OBJECTIVES)[number];

  @IsIn(FREQUENCIES)
  frequency!: (typeof FREQUENCIES)[number];

  /** TRAINING programs: MANUAL uses trainingIds, AUTO draws from every published course the organization can see. */
  @IsOptional()
  @IsIn(POOL_MODES)
  poolMode?: (typeof POOL_MODES)[number];

  /** Days to finish each course. Omitted or null = no deadline. */
  @IsOptional()
  @IsIn(DEADLINE_DAYS)
  deadlineDays?: (typeof DEADLINE_DAYS)[number] | null;

  /** Chase a course not finished this many days after it was assigned. Omitted or null = no reminder. */
  @IsOptional()
  @IsIn(REMINDER_DAYS)
  reminderAfterDays?: (typeof REMINDER_DAYS)[number] | null;

  /** SELECTION audience: any number of groups and of individual people. */
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  groupIds?: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  employeeIds?: string[];

  /** Groups never targeted by this program, whatever its audience. */
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  excludedGroupIds?: string[];

  /** TRAINING programs: the course pool, in order (FIXED uses the first one, ROTATION goes round them). */
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  trainingIds?: string[];

  @IsOptional()
  @IsIn(SELECTION_STRATEGIES)
  selectionStrategy?: (typeof SELECTION_STRATEGIES)[number];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  cooldownDays?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7)
  weeklyCap?: number;

  @IsOptional()
  @IANA_TIME_ZONE
  timezone?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(23)
  runHour?: number;

  @IsDateString()
  startAt!: string;

  @IsIn(AUDIENCE_TYPES)
  audienceType!: (typeof AUDIENCE_TYPES)[number];

  @IsOptional()
  @IsUUID()
  groupId?: string;

  @IsOptional()
  @IsIn(TRAINING_STRATEGIES)
  trainingStrategy?: (typeof TRAINING_STRATEGIES)[number];

  @IsOptional()
  @IsIn(MODES)
  mode?: (typeof MODES)[number];

  /** Required (and must be true) when `mode` is AUTOMATIC — see AwarenessProgramsController.create,
   * which also requires the `programs.automate` permission in that case. Mirrors the same
   * acknowledgement SetAwarenessProgramModeDto enforces, so a program can never end up in
   * AUTOMATIC mode — at creation or later — without both the permission and the explicit ack. */
  @IsOptional()
  @IsBoolean()
  acknowledgedAutomation?: boolean;

  /** SIMULATION programs only: carried onto every campaign this program generates — see the column
   * comment in db/schema.ts and CampaignsService.create / CampaignReportMailerService. */
  @IsOptional()
  @IsBoolean()
  sendReportEmail?: boolean;

  @IsOptional()
  @IsArray()
  @IsEmail({}, { each: true })
  reportRecipients?: string[];

  /** TRAINING programs: someone who joins the audience later gets a course without waiting for the next cycle (AUTOMATIC mode only). */
  @IsOptional()
  @IsBoolean()
  welcomeNewHires?: boolean;

  /** TRAINING programs: a cycle goes to the people whose Human Risk level is high, plus those not measured yet. */
  @IsOptional()
  @IsBoolean()
  riskFocus?: boolean;
}

export class UpdateAwarenessProgramDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsIn(OBJECTIVES)
  objective?: (typeof OBJECTIVES)[number];

  @IsOptional()
  @IsIn(FREQUENCIES)
  frequency?: (typeof FREQUENCIES)[number];

  @IsOptional()
  @IANA_TIME_ZONE
  timezone?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(23)
  runHour?: number;

  @IsOptional()
  @IsIn(AUDIENCE_TYPES)
  audienceType?: (typeof AUDIENCE_TYPES)[number];

  @IsOptional()
  @IsUUID()
  groupId?: string;

  /** SELECTION audience: any number of groups and of individual people — replaces the whole membership list,
   * same semantics as create(). Only read when audienceType is (or stays) SELECTION. */
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  groupIds?: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  employeeIds?: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  excludedGroupIds?: string[];

  @IsOptional()
  @IsIn(TRAINING_STRATEGIES)
  trainingStrategy?: (typeof TRAINING_STRATEGIES)[number];

  /** TRAINING programs: the course pool, in order — replaces the whole pool, same semantics as create(). */
  @IsOptional()
  @IsIn(POOL_MODES)
  poolMode?: (typeof POOL_MODES)[number];

  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  trainingIds?: string[];

  @IsOptional()
  @IsIn(SELECTION_STRATEGIES)
  selectionStrategy?: (typeof SELECTION_STRATEGIES)[number];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  cooldownDays?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7)
  weeklyCap?: number;

  @IsOptional()
  @IsIn(DEADLINE_DAYS)
  deadlineDays?: (typeof DEADLINE_DAYS)[number] | null;

  @IsOptional()
  @IsIn(REMINDER_DAYS)
  reminderAfterDays?: (typeof REMINDER_DAYS)[number] | null;

  /** SIMULATION programs only — see the matching field on CreateAwarenessProgramDto. */
  @IsOptional()
  @IsBoolean()
  sendReportEmail?: boolean;

  @IsOptional()
  @IsArray()
  @IsEmail({}, { each: true })
  reportRecipients?: string[];

  /** TRAINING programs: someone who joins the audience later gets a course without waiting for the next cycle (AUTOMATIC mode only). */
  @IsOptional()
  @IsBoolean()
  welcomeNewHires?: boolean;

  /** TRAINING programs: a cycle goes to the people whose Human Risk level is high, plus those not measured yet. */
  @IsOptional()
  @IsBoolean()
  riskFocus?: boolean;
}

/** Separate from UpdateAwarenessProgramDto and gated by its own `programs.automate` permission at
 * the controller level — switching a program to unattended sending is deliberately not something
 * a generic "edit" call can do as a side effect. */
export class SetAwarenessProgramModeDto {
  @IsIn(MODES)
  mode!: (typeof MODES)[number];

  @IsBoolean()
  acknowledgedAutomation!: boolean;
}
