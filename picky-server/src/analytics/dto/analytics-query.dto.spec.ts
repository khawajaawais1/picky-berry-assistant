import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ZoneAnalyticsQueryDto } from './analytics-query.dto';

async function errorsFor(query: Record<string, unknown>) {
  return validate(plainToInstance(ZoneAnalyticsQueryDto, query));
}

describe('ZoneAnalyticsQueryDto', () => {
  it('defaults to a 30-day window', async () => {
    const dto = plainToInstance(ZoneAnalyticsQueryDto, {});
    expect(dto.days).toBe(30);
    expect(await validate(dto)).toHaveLength(0);
  });

  it.each(['7', '30', '90'])('accepts the %s-day window', async (days) => {
    expect(await errorsFor({ days })).toHaveLength(0);
  });

  // Windows that differ by a day would reveal that day's total, so only three sizes are served.
  it.each(['1', '6', '8', '29', '31', '89', '91', '365', 'abc'])(
    'rejects the %s-day window',
    async (days) => {
      expect(await errorsFor({ days })).not.toHaveLength(0);
    },
  );
});
