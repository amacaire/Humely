import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { HARD_MAX_EMPLOYEES } from '../commercial/pricing-engine';
import { SELF_SERVE_PLAN_IDS, type BillingPeriod, type SelfServePlanId } from '../commercial/catalog';

export class CreateCheckoutSessionDto {
  @IsIn([...SELF_SERVE_PLAN_IDS])
  plan!: SelfServePlanId;

  @IsInt()
  @Min(1)
  @Max(HARD_MAX_EMPLOYEES)
  employees!: number;

  @IsIn(['monthly', 'annual'])
  billing!: BillingPeriod;
}

/** Plan, headcount or period change of a running subscription. `preview: true` computes what it would cost without changing anything. */
export class ChangeSubscriptionDto extends CreateCheckoutSessionDto {
  @IsOptional()
  @IsBoolean()
  preview?: boolean;
}

export class CancelSubscriptionDto {
  /** true: stop at the end of the paid period; false: undo a pending cancellation. */
  @IsBoolean()
  atPeriodEnd!: boolean;
}

export class QuoteQueryDto {
  @IsIn([...SELF_SERVE_PLAN_IDS])
  plan!: SelfServePlanId;

  // Query-string values are text: converted before validation.
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(HARD_MAX_EMPLOYEES)
  employees!: number;

  @IsIn(['monthly', 'annual'])
  billing!: BillingPeriod;
}
