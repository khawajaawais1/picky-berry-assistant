import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateTrustDto } from './update-trust.dto';
import { ReportVerdictDto } from './report-verdict.dto';

async function errors(
  cls: new () => object,
  value: Record<string, unknown>,
): Promise<string[]> {
  const found = await validate(plainToInstance(cls, value));
  return found.map((error) => error.property);
}

describe('UpdateTrustDto', () => {
  it('accepts a trust from 0 to 1 with a reason', async () => {
    for (const trust of [0, 0.5, 1]) {
      expect(
        await errors(UpdateTrustDto, {
          trust,
          reason: 'Reviewed the reports by hand.',
        }),
      ).toEqual([]);
    }
  });

  it('rejects trust outside 0 to 1, a non-number and a missing reason', async () => {
    expect(
      await errors(UpdateTrustDto, {
        trust: 1.01,
        reason: 'long enough reason',
      }),
    ).toEqual(['trust']);
    expect(
      await errors(UpdateTrustDto, {
        trust: -0.1,
        reason: 'long enough reason',
      }),
    ).toEqual(['trust']);
    expect(
      await errors(UpdateTrustDto, {
        trust: '0.5',
        reason: 'long enough reason',
      }),
    ).toEqual(['trust']);
    expect(await errors(UpdateTrustDto, { trust: 0.5 })).toEqual(['reason']);
  });

  it('rejects a reason shorter than 10 characters after trimming', async () => {
    expect(
      await errors(UpdateTrustDto, { trust: 0.5, reason: '   short   ' }),
    ).toEqual(['reason']);
  });
});

describe('ReportVerdictDto', () => {
  it('accepts the four verdicts', async () => {
    for (const verdict of ['hide', 'restore', 'confirm', 'reject']) {
      expect(
        await errors(ReportVerdictDto, { verdict, reason: 'a fine reason' }),
      ).toEqual([]);
    }
  });

  it('rejects an unknown verdict', async () => {
    expect(
      await errors(ReportVerdictDto, {
        verdict: 'delete',
        reason: 'a fine reason',
      }),
    ).toEqual(['verdict']);
  });
});
