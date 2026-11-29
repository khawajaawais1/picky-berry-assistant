import {
  ConflictException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DbService } from '../db/db.service';
import { JobsService } from '../jobs/jobs.service';
import { SpeciesService } from '../species/species.service';
import { AdminService } from './admin.service';

const ADMIN = '00000000-0000-4000-8000-0000000000a1';
const USER = '00000000-0000-4000-8000-0000000000b1';
const REPORT = '10000000-0000-4000-8000-000000000001';
const ZONE = '41d28714-df79-4218-bb99-308bca35cd6c';
const REASON = 'Checked the evidence by hand.';

interface World {
  userExists?: boolean;
  trust?: number;
  report?: {
    user_id: string | null;
    flags: string[];
  } | null;
  alreadyJudged?: boolean;
  recentPairs?: { zone_id: string; species: string }[];
}

function build(world: World) {
  const writes: { sql: string; params: unknown[] }[] = [];
  const state = { trust: world.trust ?? 0.5 };
  const client = {
    release: jest.fn(),
    query: jest.fn((sql: string, params: unknown[] = []) => {
      if (/^(BEGIN|COMMIT|ROLLBACK)/.test(sql))
        return Promise.resolve({ rows: [] });
      if (sql.includes('FROM users')) {
        return Promise.resolve({
          rows:
            world.userExists === false
              ? []
              : [{ id: USER, email: 'a@example.com' }],
        });
      }
      if (sql.includes('FROM reports WHERE id')) {
        return Promise.resolve({
          rows:
            world.report === null
              ? []
              : [
                  {
                    id: REPORT,
                    zone_id: ZONE,
                    species: 'bilberry',
                    ...world.report,
                  },
                ],
        });
      }
      if (sql.includes("action = 'report.verdict'")) {
        return Promise.resolve({
          rows: world.alreadyJudged ? [{ one: 1 }] : [],
        });
      }
      if (sql.includes('SELECT trust FROM user_trust')) {
        return Promise.resolve({ rows: [{ trust: state.trust }] });
      }
      if (sql.includes('DISTINCT zone_id')) {
        return Promise.resolve({ rows: world.recentPairs ?? [] });
      }
      if (sql.startsWith('UPDATE user_trust')) {
        state.trust = Number(params[1]);
      }
      if (/^(UPDATE|INSERT)/.test(sql)) writes.push({ sql, params });
      if (sql.includes('RETURNING flags')) {
        return Promise.resolve({ rows: [{ flags: ['admin_hidden'] }] });
      }
      return Promise.resolve({ rows: [] });
    }),
  };
  const enqueue = jest.fn().mockResolvedValue({
    job_id: 9,
    status: 'queued',
    deduplicated: false,
  });
  const service = new AdminService(
    {
      pool: { connect: jest.fn().mockResolvedValue(client), query: jest.fn() },
    } as unknown as DbService,
    { enqueue } as unknown as JobsService,
    {} as unknown as SpeciesService,
    {} as never,
  );
  return { service, writes, enqueue, state };
}

const audit = (writes: { sql: string; params: unknown[] }[]) =>
  writes.find((w) => w.sql.includes('INSERT INTO audit_log'));

describe('AdminService.setUserTrust', () => {
  it('sets trust, audits before and after, and recomputes the zones the user reported in', async () => {
    const { service, writes, enqueue, state } = build({
      trust: 0.4,
      recentPairs: [
        { zone_id: ZONE, species: 'bilberry' },
        { zone_id: ZONE, species: 'lingonberry' },
      ],
    });

    const result = await service.setUserTrust(
      USER,
      0.8,
      REASON,
      ADMIN,
      'req-1',
    );

    expect(state.trust).toBe(0.8);
    expect(result).toMatchObject({
      id: USER,
      trust: 0.8,
      previous_trust: 0.4,
      recompute_jobs: 2,
    });
    expect(enqueue).toHaveBeenCalledTimes(2);
    expect(enqueue.mock.calls[0]).toEqual([
      'recompute_zone_score',
      { zone_id: ZONE, species: 'bilberry' },
      `recompute:${ZONE}:bilberry`,
      expect.anything(),
    ]);
    const row = audit(writes)!;
    expect(row.params[1]).toBe('user.trust');
    expect(JSON.stringify(row.params)).toContain(REASON);
    expect(row.params[7]).toBe(JSON.stringify({ trust: 0.4 }));
    expect(row.params[8]).toBe(JSON.stringify({ trust: 0.8 }));
  });

  it('changes nothing and writes no audit row when the value is the same', async () => {
    const { service, writes, enqueue } = build({ trust: 0.5 });

    const result = await service.setUserTrust(
      USER,
      0.5,
      REASON,
      ADMIN,
      'req-2',
    );

    expect(result).toMatchObject({
      trust: 0.5,
      previous_trust: 0.5,
      recompute_jobs: 0,
    });
    expect(audit(writes)).toBeUndefined();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('refuses a reason under 10 characters and an unknown account', async () => {
    await expect(
      build({}).service.setUserTrust(USER, 0.5, ' short ', ADMIN, 'r'),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    await expect(
      build({ userExists: false }).service.setUserTrust(
        USER,
        0.5,
        REASON,
        ADMIN,
        'r',
      ),
    ).rejects.toThrow('Account not found');
  });
});

describe('AdminService.setReportVerdict trust verdicts', () => {
  it('confirm raises the reporter’s trust by 0.05 and keeps the report visible', async () => {
    const { service, writes, state } = build({
      trust: 0.5,
      report: { user_id: USER, flags: [] },
    });

    const result = await service.setReportVerdict(
      REPORT,
      'confirm',
      REASON,
      ADMIN,
      'req-3',
    );

    expect(state.trust).toBe(0.55);
    expect(result).toMatchObject({
      id: REPORT,
      verdict: 'confirm',
      trust_before: 0.5,
      trust_after: 0.55,
      hidden: false,
    });
    expect(writes.some((w) => w.sql.includes('array_append'))).toBe(false);
    expect(audit(writes)!.params[1]).toBe('report.verdict');
  });

  it('reject lowers trust by 0.10 and hides the report', async () => {
    const { service, writes, state, enqueue } = build({
      trust: 0.5,
      report: { user_id: USER, flags: [] },
    });

    const result = await service.setReportVerdict(
      REPORT,
      'reject',
      REASON,
      ADMIN,
      'req-4',
    );

    expect(state.trust).toBe(0.4);
    expect(result).toMatchObject({
      verdict: 'reject',
      trust_after: 0.4,
      hidden: true,
      admin_hidden: true,
    });
    expect(writes.some((w) => w.sql.includes('array_append'))).toBe(true);
    expect((enqueue.mock.calls as [string][]).map((call) => call[0])).toEqual([
      'recompute_zone_score',
      'refresh_analytics',
    ]);
  });

  it('judges a report only once', async () => {
    const { service } = build({
      report: { user_id: USER, flags: [] },
      alreadyJudged: true,
    });

    await expect(
      service.setReportVerdict(REPORT, 'confirm', REASON, ADMIN, 'req-5'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('cannot judge a report whose reporter was anonymised', async () => {
    const { service } = build({ report: { user_id: null, flags: [] } });

    await expect(
      service.setReportVerdict(REPORT, 'reject', REASON, ADMIN, 'req-6'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('needs a reason of 10 characters for a trust verdict', async () => {
    const { service } = build({ report: { user_id: USER, flags: [] } });

    await expect(
      service.setReportVerdict(REPORT, 'confirm', 'ok then', ADMIN, 'req-7'),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('leaves hide and restore without a trust change', async () => {
    const { service, state } = build({
      trust: 0.5,
      report: { user_id: USER, flags: [] },
    });

    await service.setReportVerdict(
      REPORT,
      'hide',
      'wrong species',
      ADMIN,
      'req-8',
    );

    expect(state.trust).toBe(0.5);
  });
});
