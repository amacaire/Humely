import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';

/** Client-reported usage events only. There is no xp / badge / employeeId / organizationId field: none can ever be accepted. */
export const CLIENT_ACTIVITY_TYPES = ['GAMIFICATION_VIEWED', 'LEADERBOARD_VIEWED', 'BADGE_VIEWED', 'LEADERBOARD_FILTER_CHANGED'] as const;

/** Joining or leaving the rankings — the person's own choice, nothing else. */
export class LeagueParticipationDto {
  @IsBoolean()
  optIn!: boolean;
}

export class ActivityDto {
  @IsIn([...CLIENT_ACTIVITY_TYPES])
  type!: (typeof CLIENT_ACTIVITY_TYPES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(60)
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  filter?: string;
}


export class CreateTeamChallengeDto {
  @IsUUID()
  groupId!: string;

  @IsIn(['REPORT_RATE', 'PARTICIPATION', 'TRAINING_COMPLETION'])
  metric!: 'REPORT_RATE' | 'PARTICIPATION' | 'TRAINING_COMPLETION';

  @IsInt()
  @Min(10)
  @Max(100)
  target!: number;

  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  seasonKey?: string;
}

export class RecapSeasonDto {
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  season!: string;
}

export class SendRecapDto extends RecapSeasonDto {
  @IsIn(['ACTIVE', 'ALL'])
  audience!: 'ACTIVE' | 'ALL';

  @IsBoolean()
  trackOpens!: boolean;
}

export class ComplianceRecordDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  employeesInformedAt?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  cseInformedAt?: string;

  @IsOptional()
  @IsBoolean()
  cseNotApplicable?: boolean;
}

export class RecapSubscriptionDto {
  @IsBoolean()
  subscribed!: boolean;
}
