import { Transform } from 'class-transformer';
import {
  IsNumber,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { MIN_TRUST_REASON_LENGTH } from '../trust-policy';

export class UpdateTrustDto {
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(1)
  trust!: number;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(MIN_TRUST_REASON_LENGTH)
  @MaxLength(500)
  reason!: string;
}
