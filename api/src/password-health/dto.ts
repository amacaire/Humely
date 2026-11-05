import { IsIn } from 'class-validator';
import { STRENGTH_LEVELS } from './settings';

/**
 * What a simulated login page reports: ONE of five coarse levels. Nothing else is accepted — a body with a password, a
 * hash, a length or any other field is rejected with a 400 before being read.
 */
export class CampaignStrengthDto {
  @IsIn([...STRENGTH_LEVELS])
  level!: (typeof STRENGTH_LEVELS)[number];
}
