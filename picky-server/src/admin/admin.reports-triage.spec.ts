import { DbService } from '../db/db.service';
import { JobsService } from '../jobs/jobs.service';
import { SpeciesService } from '../species/species.service';
import { AdminService } from './admin.service';

describe('AdminService report triage filters', () => {
  const actorId = '00000000-0000-4000-8000-000000000001';
  const reportId = '00000000-0000-4000-8000-000000000002';
  const zoneId = '00000000-0000-4000-8000-000000000003';
  let service: AdminService;
  let query: jest.Mock;

  beforeEach(() => {
    query = jest.fn();
    service = new AdminService(
      { pool: { query } } as unknown as DbService,
      {} as JobsService,
      {} as SpeciesService,
      {} as never,
    );
  });

  it('applies rating, trust, age, visibility and sort to the report query', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ total: 0 }] })
      .mockResolvedValueOnce({ rows: [] });

    await service.listReports({
      page: 1,
      page_size: 25,
      species: 'bilberry',
      report_id: reportId,
      min_rating: 1,
      max_rating: 2,
      max_trust: 0.5,
      days: 7,
      visibility: 'hidden',
      sort: 'oldest',
    });

    const calls = query.mock.calls as unknown[][];
    const rowsSql = String(calls[1]?.[0]);
    const rowsParams = calls[1]?.[1] as unknown[];

    expect(rowsSql).toContain('r.rating <=');
    expect(rowsSql).toContain('COALESCE(t.trust, 0.5) <=');
    expect(rowsSql).toContain('r.created_at >=');
    expect(rowsSql).toContain("$7 = 'hidden'");
    expect(rowsSql).toContain('$8::uuid IS NULL OR r.id = $8');
    expect(rowsSql).toContain('ORDER BY r.created_at ASC');
    expect(rowsParams.slice(0, 8)).toEqual([
      'bilberry',
      null,
      1,
      2,
      0.5,
      expect.any(Date),
      'hidden',
      reportId,
    ]);
    expect(rowsParams).not.toContain(actorId);
  });

  it('returns moderation flags with each report', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ total: 1 }] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: reportId,
            zone_id: zoneId,
            zone_name: 'Metsä',
            zone_h3: '8a2a1072b59ffff',
            species: 'bilberry',
            rating: 5,
            user_id: null,
            user_email: null,
            user_nickname: null,
            user_deleted: false,
            trust: 0.5,
            flags: ['admin_hidden'],
            created_at: new Date('2026-11-01T10:00:00Z'),
          },
        ],
      });

    const result = (await service.listReports({
      page: 1,
      page_size: 25,
      sort: 'newest',
    })) as { reports: Record<string, unknown>[] };

    const calls = query.mock.calls as unknown[][];
    expect(String(calls[1]?.[0])).toContain('r.flags');
    expect(result.reports[0]).toMatchObject({
      flags: ['admin_hidden'],
      hidden: true,
      admin_hidden: true,
    });
  });

  it('hides a visible report, audits it and queues a score recompute', async () => {
    const clientQuery = jest
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: reportId,
            zone_id: zoneId,
            species: 'bilberry',
            flags: [],
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [{ flags: ['admin_hidden'] }] })
      .mockResolvedValueOnce({ rows: [] });
    const release = jest.fn();
    const enqueue = jest.fn().mockResolvedValue({
      job_id: 42,
      status: 'queued',
      deduplicated: false,
    });
    service = new AdminService(
      {
        pool: {
          query,
          connect: jest.fn().mockResolvedValue({ query: clientQuery, release }),
        },
      } as unknown as DbService,
      { enqueue } as unknown as JobsService,
      {} as SpeciesService,
      {} as never,
    );

    const result = await service.setReportVerdict(
      reportId,
      'hide',
      'The photo shows the wrong species.',
      actorId,
      'request-1',
      '127.0.0.1',
      'jest',
    );

    expect(enqueue).toHaveBeenCalledWith(
      'recompute_zone_score',
      { zone_id: zoneId, species: 'bilberry' },
      `recompute:${zoneId}:bilberry`,
      expect.anything(),
    );
    expect(enqueue).toHaveBeenCalledWith(
      'refresh_analytics',
      {},
      'refresh_analytics',
      expect.anything(),
    );
    expect(result).toMatchObject({
      id: reportId,
      flags: ['admin_hidden'],
      hidden: true,
      admin_hidden: true,
      job_id: 42,
    });
    const auditCall = (clientQuery.mock.calls as unknown[][]).find(([sql]) =>
      String(sql).includes('INSERT INTO audit_log'),
    );
    expect(auditCall).toBeDefined();
    expect(auditCall?.[1]).toEqual(
      expect.arrayContaining([
        actorId,
        'report.visibility',
        'report',
        reportId,
        'request-1',
        'The photo shows the wrong species.',
      ]),
    );
    expect(release).toHaveBeenCalled();
  });

  it('restores an admin-hidden report and recomputes when it becomes visible', async () => {
    const clientQuery = jest
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: reportId,
            zone_id: zoneId,
            species: 'bilberry',
            flags: ['admin_hidden'],
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [{ flags: [] }] })
      .mockResolvedValueOnce({ rows: [] });
    const enqueue = jest.fn().mockResolvedValue({
      job_id: 43,
      status: 'queued',
      deduplicated: true,
    });
    service = new AdminService(
      {
        pool: {
          query,
          connect: jest
            .fn()
            .mockResolvedValue({ query: clientQuery, release: jest.fn() }),
        },
      } as unknown as DbService,
      { enqueue } as unknown as JobsService,
      {} as SpeciesService,
      {} as never,
    );

    const result = await service.setReportVerdict(
      reportId,
      'restore',
      'Reviewed: the report is valid.',
      actorId,
      'request-2',
    );

    expect(result).toMatchObject({
      flags: [],
      hidden: false,
      admin_hidden: false,
      job_id: 43,
      deduplicated: true,
    });
  });

  it('does not recompute when another flag still hides the report', async () => {
    const clientQuery = jest
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: reportId,
            zone_id: zoneId,
            species: 'bilberry',
            flags: ['admin_hidden', 'duplicate_day'],
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [{ flags: ['duplicate_day'] }] })
      .mockResolvedValueOnce({ rows: [] });
    const enqueue = jest.fn();
    service = new AdminService(
      {
        pool: {
          query,
          connect: jest
            .fn()
            .mockResolvedValue({ query: clientQuery, release: jest.fn() }),
        },
      } as unknown as DbService,
      { enqueue } as unknown as JobsService,
      {} as SpeciesService,
      {} as never,
    );

    const result = await service.setReportVerdict(
      reportId,
      'restore',
      'Admin visibility restored; duplicate flag remains.',
      actorId,
      'request-3',
    );

    expect(enqueue).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      flags: ['duplicate_day'],
      hidden: true,
      admin_hidden: false,
      job_id: null,
    });
  });

  it('rejects a second hide without writing an audit row', async () => {
    const clientQuery = jest
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: reportId,
            zone_id: zoneId,
            species: 'bilberry',
            flags: ['admin_hidden'],
          },
        ],
      });
    const release = jest.fn();
    service = new AdminService(
      {
        pool: {
          query,
          connect: jest.fn().mockResolvedValue({ query: clientQuery, release }),
        },
      } as unknown as DbService,
      { enqueue: jest.fn() } as unknown as JobsService,
      {} as SpeciesService,
      {} as never,
    );

    await expect(
      service.setReportVerdict(
        reportId,
        'hide',
        'Duplicate hide request.',
        actorId,
        'request-4',
      ),
    ).rejects.toMatchObject({
      response: { error: 'REPORT_ALREADY_HIDDEN' },
    });
    expect(
      clientQuery.mock.calls.some(([sql]) =>
        String(sql).includes('INSERT INTO audit_log'),
      ),
    ).toBe(false);
    expect(release).toHaveBeenCalled();
  });
});
