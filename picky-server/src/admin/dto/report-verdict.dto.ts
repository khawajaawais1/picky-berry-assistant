import { Transform } from 'class-transformer';
import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';

export const REPORT_VERDICTS = [
  'hide',
  'restore',
  'confirm',
  'reject',
] as const;
export type ReportVerdict = (typeof REPORT_VERDICTS)[number];

export class ReportVerdictDto {
  @IsIn(REPORT_VERDICTS)
  verdict!: ReportVerdict;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}
