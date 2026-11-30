import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { LIST_FILTERS, NOTIFICATION_TYPES, SEARCH_MAX_LENGTH, type ListFilter, type NotificationType } from './notification-rules';

/** Query of GET /notifications. Anything else, or a value that is not what it says (`?page=abc`), is a 400 — never a database error. */
export class ListNotificationsQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10_000)
  page?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  limit?: number;

  @IsOptional() @IsIn(LIST_FILTERS)
  filter?: ListFilter;

  @IsOptional() @IsIn(NOTIFICATION_TYPES)
  type?: NotificationType;

  /** Text to find in the title or the body. */
  @IsOptional() @IsString() @MaxLength(SEARCH_MAX_LENGTH)
  q?: string;
}
