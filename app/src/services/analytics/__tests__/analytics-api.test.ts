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
        by_species: [{ species: 'bilberry', count: 5, avg_rating: 4.2 }],
      },
      daily: [{ date: '2026-11-10', visits: null, reports: 2 }],
    };
    const parsed = parseZoneAnalytics(body);
    expect(parsed).not.toBeNull();
    expect(parsed!.zoneId).toBe('z1');
    expect(parsed!.visits).toMatchObject({ suppressed: true });
    expect(parsed!.reports).toMatchObject({ suppressed: false, count: 5 });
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
