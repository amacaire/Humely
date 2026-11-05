import { IsString, MinLength } from 'class-validator';

export class RegisterEmailDomainDto {
  @IsString()
  @MinLength(3)
  domain!: string;
}
