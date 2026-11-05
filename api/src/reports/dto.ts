import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

/** `organizationId` is deliberately NOT here: the archive always belongs to the caller's own organization (from the
 * session), and forbidNonWhitelisted (main.ts) rejects any attempt to send one outright. */
export class CreateReportSnapshotDto {
  @IsIn(['MONTH', 'QUARTER'])
  periodType!: 'MONTH' | 'QUARTER';

  @IsInt()
  @Min(2000)
  @Max(2100)
  year!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  month?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  quarter?: number;
}
