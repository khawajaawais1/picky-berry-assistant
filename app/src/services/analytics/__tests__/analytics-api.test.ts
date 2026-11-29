import type { ApiClient, ApiRequest, ApiResult } from '@/services/api';

import { createAnalyticsApi, parseMyAnalytics, parseZoneAnalytics } from '../analytics-api';

function clientAnswering(result: ApiResult<unknown>) {
  const request = jest.fn(async (req: ApiRequest<unknown>): Promise<ApiResult<unknown>> => {
    if (!result.ok) return result;
    const data = req.parse(result.data);
    return data === null
      ? { ok: false, error: { kind: 'invalid-response', status: result.status } }
      : { ...result, data };
  });
  return { client: { request } as unknown as ApiClient, request };
}

describe('parseMyAnalytics', () => {
  it('reads the caller’s rolling activity', () => {
    const body = {
      window: { days: 30, from: '2026-11-01', to: '2026-11-30', timezone: 'Europe/Helsinki' },
      visits: { count: 2, total_stay_min: 120, median_stay_min: 60, longest_stay_min: 90 },
      zones_visited: {
        count: 1,
        top: [
          {
            zone_id: 'z1',
            zone_name: 'Zone',
            visits: 2,
            median_stay_min: 60,
            last_visit_at: '2026-11-10T10:00:00.000Z',
          },
        ],
      },
      reports: { count: 1, by_species: [{ species: 'bilberry', count: 1, avg_rating: 4 }] },
      daily: [{ date: '2026-11-10', visits: 1, stay_min: 60, reports: 1 }],
    };
    const parsed = parseMyAnalytics(body);
    expect(parsed).not.toBeNull();
    expect(parsed!.visits).toMatchObject({ count: 2, totalStayMin: 120 });
    expect(parsed!.zonesVisited.top[0]).toMatchObject({ zoneId: 'z1', visits: 2 });
    expect(parsed!.reports.bySpecies[0]).toMatchObject({ species: 'bilberry', avgRating: 4 });
    expect(parsed!.daily[0]).toMatchObject({ date: '2026-11-10', stayMin: 60 });
  });

  it('returns null for an unreadable body', () => {
    expect(parseMyAnalytics(null)).toBeNull();
    expect(parseMyAnalytics({})).toBeNull();
  });
});

describe('parseZoneAnalytics', () => {
  it('reads a zone’s analytics, including suppressed stats', () => {
    const body = {
      zone_id: 'z1',
      zone_name: 'Zone',
      window: { days: 30, from: '2026-11-01', to: '2026-11-30', timezone: 'Europe/Helsinki' },
      as_of: '2026-11-30T00:00:00.000Z',
      min_users: 3,
      visits: { suppressed: true },
      reports: {
        suppressed: false,
        count: 5,
        reporters: 3,
        avg_rating: 4.2,
        by_species: [{ species: 'bilberry', reports: 5, avg_rating: 4.2 }],
      },
      daily: [{ date: '2026-11-10', visits: null, reports: 2 }],
    };
    const parsed = parseZoneAnalytics(body);
    expect(parsed).not.toBeNull();
    expect(parsed!.zoneId).toBe('z1');
    expect(parsed!.visits).toMatchObject({ suppressed: true });
    expect(parsed!.reports).toMatchObject({
      suppressed: false,
      count: 5,
      bySpecies: [{ species: 'bilberry', count: 5, avgRating: 4.2 }],
    });
    expect(parsed!.daily[0]).toMatchObject({ date: '2026-11-10', visits: null, reports: 2 });
  });

  it('returns null for an unreadable body', () => {
    expect(parseZoneAnalytics(null)).toBeNull();
    expect(parseZoneAnalytics({})).toBeNull();
  });
});

describe('createAnalyticsApi', () => {
  it('reads the caller’s analytics with the given window', async () => {
    const body = {
      window: { days: 7, from: '2026-11-24', to: '2026-11-30', timezone: 'Europe/Helsinki' },
      visits: { count: 0, total_stay_min: 0, median_stay_min: null, longest_stay_min: null },
      zones_visited: { count: 0, top: [] },
      reports: { count: 0, by_species: [] },
      daily: [],
    };
    const { client, request } = clientAnswering({ ok: true, status: 200, data: body });
    const api = createAnalyticsApi({ client });
    const result = await api.mine({ days: 7, top: 3 });
    expect(result.visits.count).toBe(0);
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'GET', path: '/me/analytics', query: { days: 7, top: 3 } }),
    );
  });

  it('reads a zone’s analytics', async () => {
    const body = {
      zone_id: 'z1',
      zone_name: 'Zone',
      window: { days: 30, from: '2026-11-01', to: '2026-11-30', timezone: 'Europe/Helsinki' },
      as_of: '2026-11-30T00:00:00.000Z',
      min_users: 3,
      visits: { suppressed: true },
      reports: { suppressed: true },
      daily: [],
    };
    const { client, request } = clientAnswering({ ok: true, status: 200, data: body });
    const api = createAnalyticsApi({ client });
    const result = await api.forZone('z 1');
    expect(result.zoneId).toBe('z1');
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'GET', path: '/analytics/zones/z%201' }),
    );
  });
});

describe('analytics read errors', () => {
  it('throws on a failed mine read', async () => {
    const { client } = clientAnswering({ ok: false, error: { kind: 'network' } });
    const api = createAnalyticsApi({ client });
    await expect(api.mine()).rejects.toThrow();
  });

  it('throws on a failed zone read', async () => {
    const { client } = clientAnswering({ ok: false, error: { kind: 'network' } });
    const api = createAnalyticsApi({ client });
    await expect(api.forZone('z1')).rejects.toThrow();
  });
});

describe('parseMyAnalytics invalid bodies', () => {
  it('returns null for missing or bad fields', () => {
    expect(parseMyAnalytics(null)).toBeNull();
    expect(parseMyAnalytics({})).toBeNull();
    expect(
      parseMyAnalytics({ window: { days: 1, from: 'a', to: 'b', timezone: 'Europe/Helsinki' } }),
    ).toBeNull();
    expect(
      parseMyAnalytics({
        window: { days: 1, from: 'a', to: 'b', timezone: 'Europe/Helsinki' },
        visits: { count: 0, total_stay_min: 0, median_stay_min: null, longest_stay_min: null },
        zones_visited: { count: 0, top: [] },
        reports: { count: 0, by_species: [] },
        daily: 'nope',
      }),
    ).toBeNull();
  });
});

describe('parseZoneAnalytics invalid bodies', () => {
  it('returns null for missing or bad fields', () => {
    expect(parseZoneAnalytics(null)).toBeNull();
    expect(parseZoneAnalytics({})).toBeNull();
    expect(
      parseZoneAnalytics({
        zone_id: 'z1',
        window: { days: 1, from: 'a', to: 'b', timezone: 'Europe/Helsinki' },
        as_of: 'x',
        min_users: 3,
        visits: { suppressed: false, count: 1, visitors: 1, median_stay_min: null },
        reports: { suppressed: false, count: 1, reporters: 1, avg_rating: null, by_species: [] },
        daily: 'nope',
      }),
    ).toBeNull();
  });
});

describe('parseZoneAnalytics invalid suppressed', () => {
  it('returns null for non-boolean suppressed', () => {
    const base = {
      zone_id: 'z1',
      window: { days: 1, from: 'a', to: 'b', timezone: 'Europe/Helsinki' },
      as_of: 'x',
      min_users: 3,
      daily: [],
    };
    expect(
      parseZoneAnalytics({
        ...base,
        visits: { suppressed: 'nope' },
        reports: { suppressed: true },
      }),
    ).toBeNull();
    expect(
      parseZoneAnalytics({
        ...base,
        visits: { suppressed: true },
        reports: { suppressed: 'nope' },
      }),
    ).toBeNull();
  });
});

describe('parseZoneAnalytics invalid counts', () => {
  it('returns null when suppressed false has bad counts', () => {
    const base = {
      zone_id: 'z1',
      window: { days: 1, from: 'a', to: 'b', timezone: 'Europe/Helsinki' },
      as_of: 'x',
      min_users: 3,
      daily: [],
    };
    expect(
      parseZoneAnalytics({
        ...base,
        visits: { suppressed: false, count: null, visitors: 1, median_stay_min: null },
        reports: { suppressed: true },
      }),
    ).toBeNull();
    expect(
      parseZoneAnalytics({
        ...base,
        visits: { suppressed: false, count: 1, visitors: null, median_stay_min: null },
        reports: { suppressed: true },
      }),
    ).toBeNull();
    expect(
      parseZoneAnalytics({
        ...base,
        visits: { suppressed: true },
        reports: { suppressed: false, count: null, reporters: 1, avg_rating: null, by_species: [] },
      }),
    ).toBeNull();
    expect(
      parseZoneAnalytics({
        ...base,
        visits: { suppressed: true },
        reports: { suppressed: false, count: 1, reporters: null, avg_rating: null, by_species: [] },
      }),
    ).toBeNull();
  });
});

describe('parseZoneAnalytics valid suppressed false', () => {
  it('parses valid suppressed false stats', () => {
    const body = {
      zone_id: 'z1',
      zone_name: 'Zone',
      window: { days: 30, from: '2026-11-01', to: '2026-11-30', timezone: 'Europe/Helsinki' },
      as_of: '2026-11-30T00:00:00.000Z',
      min_users: 3,
      visits: { suppressed: false, count: 2, visitors: 2, median_stay_min: 5 },
      reports: {
        suppressed: false,
        count: 2,
        reporters: 2,
        avg_rating: 4,
        by_species: [{ species: 'bilberry', count: 2, avg_rating: 4 }],
      },
      daily: [],
    };
    expect(parseZoneAnalytics(body)).not.toBeNull();
  });
});

describe('parse analytics bad entries', () => {
  it('drops bad entries in my analytics', () => {
    const body = {
      window: { days: 1, from: 'a', to: 'b', timezone: 'Europe/Helsinki' },
      visits: { count: 0, total_stay_min: 0, median_stay_min: null, longest_stay_min: null },
      zones_visited: {
        count: 0,
        top: [{ bad: true }, { zone_id: 'z', visits: 1, median_stay_min: 1, last_visit_at: 'x' }],
      },
      reports: {
        count: 0,
        by_species: [{ bad: true }, { species: 's', count: 1, avg_rating: null }],
      },
      daily: [{ bad: true }, { date: '2026-01-01', visits: 1, stay_min: 1, reports: 1 }],
    };
    // invalid last_visit_at makes the second top entry drop, but body still parses
    expect(parseMyAnalytics(body)).not.toBeNull();
  });

  it('drops bad entries in zone analytics', () => {
    const body = {
      zone_id: 'z1',
      zone_name: 'Zone',
      window: { days: 1, from: 'a', to: 'b', timezone: 'Europe/Helsinki' },
      as_of: 'x',
      min_users: 3,
      visits: { suppressed: true },
      reports: {
        suppressed: false,
        count: 1,
        reporters: 1,
        avg_rating: null,
        by_species: [{ bad: true }, { species: 's', count: 1, avg_rating: null }],
      },
      daily: [
        { bad: true },
        { date: '2026-01-01', visits: 1, reports: 1 },
        { date: '2026-01-02', visits: 'bad', reports: 1 },
        { date: '2026-01-03', visits: 1, reports: 'bad' },
      ],
    };
    expect(parseZoneAnalytics(body)).not.toBeNull();
  });
});

describe('the analytics boundary', () => {
  const WINDOW = { days: 30, from: '2026-11-01', to: '2026-11-30', timezone: 'Europe/Helsinki' };
  const MINE = {
    window: WINDOW,
    visits: { count: 1, total_stay_min: 30, median_stay_min: 30, longest_stay_min: 30 },
    zones_visited: { count: 1, top: [] },
    reports: { count: 0, by_species: [] },
    daily: [],
  };
  const ZONE = {
    zone_id: 'z1',
    zone_name: null,
    window: WINDOW,
    as_of: '2026-11-30T00:00:00.000Z',
    min_users: 3,
    visits: { suppressed: true },
    reports: {
      suppressed: false,
      count: 1,
      reporters: 3,
      avg_rating: 4,
      by_species: [{ species: 'bilberry', reports: 1, avg_rating: 4 }],
    },
    daily: [],
  };

  it('refuses a window it cannot place in Helsinki days', () => {
    expect(parseMyAnalytics({ ...MINE, window: { ...WINDOW, timezone: 'UTC' } })).toBeNull();
    expect(parseMyAnalytics({ ...MINE, window: { ...WINDOW, days: '30' } })).toBeNull();
  });

  it('refuses the caller’s analytics without its visit totals', () => {
    expect(parseMyAnalytics({ ...MINE, visits: { count: 1 } })).toBeNull();
  });

  it('drops the caller’s rows that are not objects, keeping the readable ones', () => {
    const parsed = parseMyAnalytics({
      ...MINE,
      zones_visited: {
        count: 1,
        top: [
          'z1',
          {
            zone_id: 'z1',
            zone_name: 'Zone',
            visits: 1,
            median_stay_min: 30,
            last_visit_at: '2026-11-20T10:00:00.000Z',
          },
        ],
      },
      reports: { count: 1, by_species: [null, { species: 'bilberry', count: 1, avg_rating: 4 }] },
      daily: [7, { date: '2026-11-20', visits: 1, stay_min: 30, reports: 1 }],
    });

    expect(parsed?.zonesVisited.top.map((zone) => zone.zoneId)).toEqual(['z1']);
    expect(parsed?.reports.bySpecies.map((entry) => entry.species)).toEqual(['bilberry']);
    expect(parsed?.daily.map((day) => day.date)).toEqual(['2026-11-20']);
  });

  it('refuses a zone’s analytics without its refresh time or its blocks', () => {
    expect(parseZoneAnalytics({ ...ZONE, as_of: undefined })).toBeNull();
    expect(parseZoneAnalytics({ ...ZONE, visits: 'hidden' })).toBeNull();
  });

  it('drops a zone’s rows that are not objects, keeping the readable ones', () => {
    const parsed = parseZoneAnalytics({
      ...ZONE,
      reports: {
        ...ZONE.reports,
        by_species: ['bilberry', { species: 'bilberry', reports: 1, avg_rating: 4 }],
      },
      daily: [null, { date: '2026-11-20', visits: null, reports: 1 }],
    });

    expect(parsed?.reports).toMatchObject({
      bySpecies: [{ species: 'bilberry', count: 1, avgRating: 4 }],
    });
    expect(parsed?.daily).toEqual([{ date: '2026-11-20', visits: null, reports: 1 }]);
  });
});
