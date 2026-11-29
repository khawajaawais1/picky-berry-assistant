import { ConfigService } from '@nestjs/config';
import { DbService } from '../db/db.service';
import { AnalyticsService } from './analytics.service';

const ZONE_ID = 'c0a80101-0000-4000-8000-000000000003';

interface ZoneFixture {
  visitors: number;
  visitCount: number;
  reporters: number;
  reportCount: number;
  reportAvg: number;
  shownReporters?: number;
  species: Array<{
    species: string;
    reports: number;
    reporters: number;
    rating_sum: number;
    rating_count: number;
  }>;
  daily: Array<{
    date: string;
    visits: number;
    reports: number;
    visitors: number;
    reporters: number;
  }>;
}

let lastQuery: jest.Mock;

function buildService(fixture: ZoneFixture): AnalyticsService {
  const query = jest.fn((sql: string) => {
    if (sql.includes('FROM zones')) {
      return Promise.resolve({ rows: [{ id: ZONE_ID, name: 'Test zone' }] });
    }
    if (sql.includes('analytics_refresh')) {
      return Promise.resolve({
        rows: [{ refreshed_at: new Date('2026-11-28T10:00:00.000Z') }],
      });
    }
    if (sql.includes('generate_series')) {
      return Promise.resolve({ rows: fixture.daily });
    }
    if (sql.includes('species = ANY')) {
      return Promise.resolve({
        rows: [{ reporters: fixture.shownReporters ?? fixture.reporters }],
      });
    }
    if (sql.includes('GROUP BY species')) {
      return Promise.resolve({ rows: fixture.species });
    }
    if (sql.includes('FROM visits')) {
      return Promise.resolve({
        rows: [
          {
            count: fixture.visitCount,
            visitors: fixture.visitors,
            median_stay_min: 30,
          },
        ],
      });
    }
    return Promise.resolve({
      rows: [
        {
          count: fixture.reportCount,
          reporters: fixture.reporters,
          avg_rating: fixture.reportAvg,
        },
      ],
    });
  });
  lastQuery = query;
  const config = {
    get: (key: string, defaultValue?: unknown) =>
      key === 'ANALYTICS_MIN_USERS' ? 3 : defaultValue,
  } as unknown as ConfigService;
  return new AnalyticsService(
    { pool: { query } } as unknown as DbService,
    config,
  );
}

const emptyFixture: ZoneFixture = {
  visitors: 0,
  visitCount: 0,
  reporters: 0,
  reportCount: 0,
  reportAvg: 0,
  species: [],
  daily: [],
};

describe('AnalyticsService.zone small-group protection', () => {
  it('hides a day that only one or two people contributed to, even when the window is visible', async () => {
    const service = buildService({
      ...emptyFixture,
      visitors: 5,
      visitCount: 8,
      reporters: 5,
      reportCount: 8,
      species: [
        {
          species: 'bilberry',
          reports: 8,
          reporters: 5,
          rating_sum: 32,
          rating_count: 8,
        },
      ],
      daily: [
        {
          date: '2026-11-25',
          visits: 1,
          reports: 1,
          visitors: 1,
          reporters: 1,
        },
        {
          date: '2026-11-26',
          visits: 5,
          reports: 4,
          visitors: 3,
          reporters: 3,
        },
        {
          date: '2026-11-27',
          visits: 0,
          reports: 0,
          visitors: 0,
          reporters: 0,
        },
        {
          date: '2026-11-28',
          visits: 2,
          reports: 2,
          visitors: 2,
          reporters: 2,
        },
      ],
    });

    const body = (await service.zone(ZONE_ID, 30)) as {
      daily: Array<{
        date: string;
        visits: number | null;
        reports: number | null;
      }>;
    };

    expect(body.daily).toEqual([
      { date: '2026-11-25', visits: null, reports: null },
      { date: '2026-11-26', visits: 5, reports: 4 },
      { date: '2026-11-27', visits: 0, reports: 0 },
      { date: '2026-11-28', visits: null, reports: null },
    ]);
  });

  it('does not let a hidden species be recovered by subtracting from the totals', async () => {
    const service = buildService({
      ...emptyFixture,
      reporters: 4,
      reportCount: 10,
      reportAvg: 3.4,
      species: [
        {
          species: 'bilberry',
          reports: 6,
          reporters: 3,
          rating_sum: 24,
          rating_count: 6,
        },
        {
          species: 'lingonberry',
          reports: 4,
          reporters: 1,
          rating_sum: 10,
          rating_count: 4,
        },
      ],
    });

    const body = (await service.zone(ZONE_ID, 30)) as {
      reports: {
        count: number;
        avg_rating: number | null;
        by_species: Array<{ species: string }>;
      };
    };

    expect(body.reports.by_species.map((row) => row.species)).toEqual([
      'bilberry',
    ]);
    expect(body.reports.count).toBe(6);
    expect(body.reports.avg_rating).toBe(4);
  });

  it('keeps the totals unchanged when every species reaches the threshold', async () => {
    const service = buildService({
      ...emptyFixture,
      reporters: 4,
      reportCount: 10,
      reportAvg: 3.4,
      species: [
        {
          species: 'bilberry',
          reports: 6,
          reporters: 3,
          rating_sum: 24,
          rating_count: 6,
        },
        {
          species: 'lingonberry',
          reports: 4,
          reporters: 3,
          rating_sum: 10,
          rating_count: 4,
        },
      ],
    });

    const body = (await service.zone(ZONE_ID, 30)) as {
      reports: { count: number; avg_rating: number | null };
    };

    expect(body.reports.count).toBe(10);
    expect(body.reports.avg_rating).toBe(3.4);
  });

  it('counts only the people who reported a shown species', async () => {
    const service = buildService({
      ...emptyFixture,
      reporters: 4,
      shownReporters: 3,
      reportCount: 10,
      reportAvg: 3.4,
      species: [
        {
          species: 'bilberry',
          reports: 6,
          reporters: 3,
          rating_sum: 24,
          rating_count: 6,
        },
        {
          species: 'lingonberry',
          reports: 4,
          reporters: 1,
          rating_sum: 10,
          rating_count: 4,
        },
      ],
    });

    const body = (await service.zone(ZONE_ID, 30)) as {
      reports: { reporters: number };
    };

    expect(body.reports.reporters).toBe(3);
  });

  it('suppresses the report group when no species reaches the threshold', async () => {
    const service = buildService({
      ...emptyFixture,
      reporters: 3,
      reportCount: 3,
      reportAvg: 4,
      daily: [
        {
          date: '2026-11-26',
          visits: 0,
          reports: 3,
          visitors: 0,
          reporters: 3,
        },
      ],
      species: [
        {
          species: 'bilberry',
          reports: 1,
          reporters: 1,
          rating_sum: 4,
          rating_count: 1,
        },
        {
          species: 'lingonberry',
          reports: 1,
          reporters: 1,
          rating_sum: 4,
          rating_count: 1,
        },
        {
          species: 'crowberry',
          reports: 1,
          reporters: 1,
          rating_sum: 4,
          rating_count: 1,
        },
      ],
    });

    const body = (await service.zone(ZONE_ID, 30)) as {
      reports: unknown;
      daily: Array<{ reports: number | null }>;
    };

    expect(body.reports).toEqual({ suppressed: true });
    expect(body.daily.every((day) => day.reports === null)).toBe(true);
  });

  it('computes the daily series live and only from the species that are shown', async () => {
    const service = buildService({
      ...emptyFixture,
      reporters: 4,
      reportCount: 10,
      reportAvg: 3.4,
      species: [
        {
          species: 'bilberry',
          reports: 6,
          reporters: 3,
          rating_sum: 24,
          rating_count: 6,
        },
        {
          species: 'lingonberry',
          reports: 4,
          reporters: 1,
          rating_sum: 10,
          rating_count: 4,
        },
      ],
    });

    await service.zone(ZONE_ID, 30);

    const dailyCall = lastQuery.mock.calls.find(([sql]) =>
      String(sql).includes('generate_series'),
    ) as [string, unknown[]];
    expect(dailyCall[0]).not.toContain('mv_zone_daily');
    expect(dailyCall[1]).toContainEqual(['bilberry']);
    expect(JSON.stringify(dailyCall[1])).not.toContain('lingonberry');
  });

  it('stamps the response with the time it was computed, not a view refresh', async () => {
    const service = buildService({ ...emptyFixture });
    const before = Date.now();

    const body = (await service.zone(ZONE_ID, 30)) as { as_of: string };

    expect(new Date(body.as_of).getTime()).toBeGreaterThanOrEqual(
      before - 1000,
    );
    expect(
      lastQuery.mock.calls.some(([sql]) =>
        String(sql).includes('analytics_refresh'),
      ),
    ).toBe(false);
  });
});
