import { IsEmail, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

// The text columns are varchar(255): a longer value used to reach the database and come back as a 500.

export class UpsertSmtpConfigDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  host!: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  port!: number;

  @IsIn(['NONE', 'STARTTLS', 'TLS'])
  encryption!: 'NONE' | 'STARTTLS' | 'TLS';

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  username!: string;

  /** Optional on update: omit to keep the currently stored password unchanged. */
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  password?: string;

  @IsEmail()
  @MaxLength(255)
  fromEmail!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  fromName!: string;
}

export class SendTestEmailDto {
  @IsEmail()
  to!: string;
}
