import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { REAL_REPORT_VERDICTS, type RealReportVerdict } from './real-report-verdict';

const SOURCES = ['OUTLOOK', 'GMAIL', 'OTHER'] as const;

/** Body sent by the Outlook/Gmail add-in when the employee clicks "Signaler". Nothing here is
 * trusted as an authorization mechanism — reporterEmail is only ever used to look up a matching
 * employee for triage display, never to grant access to anything. */
export class ReportPhishingDto {
  @IsEmail()
  reporterEmail!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reportToken?: string;

  /** The organisation's key, built into its Outlook manifest / Gmail script (ReportButtonService.installationKey). */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reportKey?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  senderEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  messageId?: string;

  @IsOptional()
  @IsIn(SOURCES)
  source?: (typeof SOURCES)[number];
}

/** Triage of one real reported e-mail by the security team. `applyToSameMessage`: also qualify the other reports of the same
 * message that are still to be qualified (a phishing wave reported by many people is triaged once). */
export class QualifyRealReportDto {
  @IsIn([...REAL_REPORT_VERDICTS])
  verdict!: RealReportVerdict;

  @IsOptional()
  @IsBoolean()
  applyToSameMessage?: boolean;
}
