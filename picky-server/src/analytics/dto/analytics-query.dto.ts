import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { parseNumericInput } from '../../common/utils/numeric-input';

export class MyAnalyticsQueryDto {
  @IsOptional()
  @Transform(({ value }) => parseNumericInput(value))
  @IsInt()
  @Min(1)
  @Max(365)
  days = 30;

  @IsOptional()
  @Transform(({ value }) => parseNumericInput(value))
  @IsInt()
  @Min(1)
  @Max(20)
  top = 5;
}

/**
 * Zone figures are served for three window sizes only. Two windows that differ by one day would
 * reveal that day's total, however many people the larger window has; 7, 30 and 90 differ by weeks.
 */
export const ZONE_ANALYTICS_WINDOWS = [7, 30, 90] as const;

export class ZoneAnalyticsQueryDto {
  @IsOptional()
  @Transform(({ value }) => parseNumericInput(value))
  @IsInt()
  @IsIn(ZONE_ANALYTICS_WINDOWS)
  days = 30;
}
