import { IsEmail, IsIn, IsInt, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';

export class UpsertSmtpConfigDto {
  @IsString()
  @MinLength(1)
  host!: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  port!: number;

  @IsIn(['NONE', 'STARTTLS', 'TLS'])
  encryption!: 'NONE' | 'STARTTLS' | 'TLS';

  @IsString()
  @MinLength(1)
  username!: string;

  /** Optional on update: omit to keep the currently stored password unchanged. */
  @IsOptional()
  @IsString()
  @MinLength(1)
  password?: string;

  @IsEmail()
  fromEmail!: string;

  @IsString()
  @MinLength(1)
  fromName!: string;
}

export class SendTestEmailDto {
  @IsEmail()
  to!: string;
}
