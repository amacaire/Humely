import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';
import { MAX_SIMULATED_PEOPLE } from './risk-insights.service';

/** Body of POST /risk/simulate. Only what to simulate: never an organisation, a person or a score. */
export class SimulateDto {
  @IsOptional() @IsBoolean() completePendingTrainings?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_SIMULATED_PEOPLE) trainPriorityPeople?: number;
}
