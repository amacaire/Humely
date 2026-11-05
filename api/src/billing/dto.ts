import { IsIn, IsInt, Max, Min } from 'class-validator';
import { MAX_EMPLOYEES, MIN_EMPLOYEES, type BillingPeriod, type PlanId } from './pricing';

export class CreateCheckoutSessionDto {
  @IsIn(['essentiel', 'pro', 'academie'])
  plan!: PlanId;

  @IsInt()
  @Min(MIN_EMPLOYEES)
  @Max(MAX_EMPLOYEES)
  employees!: number;

  @IsIn(['monthly', 'annual'])
  billing!: BillingPeriod;
}
