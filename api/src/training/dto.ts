import { IsArray, IsInt, IsOptional, IsString, Min, MinLength } from 'class-validator';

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
