import { Transform, Type } from 'class-transformer';
import { IsArray, IsIn, IsInt, IsObject, IsOptional, IsString, IsUrl, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { TRAINING_DIFFICULTIES, TRAINING_SCOPES, TRAINING_SORTS, TRAINING_STATUSES, MAX_LIMIT } from './library-query';

const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateTrainingDto {
  @IsString()
  @MinLength(1)
  title!: string;

  @IsString()
  @MinLength(1)
  category!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  durationMinutes?: number;

  @IsOptional()
  @IsArray()
  steps?: Array<{ title: string; body: string }>;

  @IsOptional()
  @IsArray()
  questions?: Array<{ question: string; options: string[]; correctIndex: number }>;
}

/** Query of GET /trainings. Unknown parameters are rejected by the global ValidationPipe (forbidNonWhitelisted). */
export class ListTrainingsQueryDto {
  @IsOptional() @Transform(trimmed) @IsString() @MaxLength(100) search?: string;
  @IsOptional() @Transform(trimmed) @IsString() @MaxLength(100) category?: string;
  @IsOptional() @IsIn(TRAINING_STATUSES) status?: (typeof TRAINING_STATUSES)[number];
  @IsOptional() @IsIn(TRAINING_SCOPES) scope?: (typeof TRAINING_SCOPES)[number];
  @IsOptional() @IsIn(TRAINING_SORTS) sort?: (typeof TRAINING_SORTS)[number];
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(MAX_LIMIT) limit?: number;
}

/**
 * Metadata of a new course. `organizationId`, `scope`, `status`, `createdBy` and `slug` are deliberately NOT here: they are decided by the
 * server (tenant from the token, scope ORGANIZATION, status DRAFT), and sending any of them is rejected outright (400) rather than ignored.
 */
export class CreateTrainingDraftDto {
  @Transform(trimmed) @IsString() @MinLength(1) @MaxLength(160) title!: string;
  @IsOptional() @Transform(trimmed) @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @Transform(trimmed) @IsString() @MinLength(1) @MaxLength(100) category?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(480) durationMinutes?: number;
  @IsOptional() @IsIn(TRAINING_DIFFICULTIES) difficulty?: (typeof TRAINING_DIFFICULTIES)[number];
  // http allowed alongside https for the same reason as the slide sanitizer (rich-text.ts): the studio's own upload
  // endpoint can return a same-origin http URL in local dev. Rendered in <img> for every member of the organization.
  @IsOptional() @IsUrl({ protocols: ['http', 'https'], require_protocol: true }) @MaxLength(2000) thumbnailUrl?: string;
}

export class UpdateTrainingMetadataDto {
  @IsOptional() @Transform(trimmed) @IsString() @MinLength(1) @MaxLength(160) title?: string;
  @IsOptional() @Transform(trimmed) @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @Transform(trimmed) @IsString() @MinLength(1) @MaxLength(100) category?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(480) durationMinutes?: number;
  @ValidateIf((_, value) => value !== null) @IsOptional() @IsIn(TRAINING_DIFFICULTIES) difficulty?: (typeof TRAINING_DIFFICULTIES)[number] | null;
  // http allowed alongside https (see CreateTrainingDraftDto above) — never javascript:/data:. Rendered in <img> for every member.
  @ValidateIf((_, value) => value !== null) @IsOptional() @IsUrl({ protocols: ['http', 'https'], require_protocol: true }) @MaxLength(2000) thumbnailUrl?: string | null;
}

/**
 * Body of PATCH /trainings/:id/content — the Course Studio's autosave. `content` is deep-validated by `validateCourseDocument`
 * in the service (a recursive, polymorphic shape that doesn't map onto class-validator's decorators, same reasoning as a
 * VISUAL template's `blocks`); this only checks it is an object at all. `revision` is the optimistic-concurrency token: the
 * caller must echo the revision it last loaded, or the write is refused (409) rather than silently overwriting.
 */
export class UpdateTrainingContentDto {
  @Type(() => Number) @IsInt() @Min(0) revision!: number;
  @IsObject() content!: Record<string, unknown>;
}

/** Query of GET /admin/trainings (Humely staff). */
export class AdminListTrainingsQueryDto {
  @IsOptional() @Transform(trimmed) @IsString() @MaxLength(100) search?: string;
  @IsOptional() @IsIn(TRAINING_STATUSES) status?: (typeof TRAINING_STATUSES)[number];
}
