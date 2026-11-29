import { type ApiClient, type ApiFailure } from '@/services/api';

export type AnalyticsWindow = {
  days: number;
  from: string;
  to: string;
  timezone: 'Europe/Helsinki';
};

export type MyTopZone = {
  zoneId: string;
  zoneName: string | null;
  visits: number;
  medianStayMin: number;
  lastVisitAt: string;
};

export type MySpeciesReports = {
  species: string;
  count: number;
  avgRating: number | null;
};

export type MyDailyActivity = {
  date: string;
  visits: number;
  stayMin: number;
  reports: number;
};

export type MyAnalytics = {
  window: AnalyticsWindow;
  visits: {
    count: number;
    totalStayMin: number;
    medianStayMin: number | null;
    longestStayMin: number | null;
  };
  zonesVisited: {
    count: number;
    top: MyTopZone[];
  };
  reports: {
    count: number;
    bySpecies: MySpeciesReports[];
  };
  daily: MyDailyActivity[];
};

export type ZoneVisitStats =
  | { suppressed: true }
  | { suppressed: false; count: number; visitors: number; medianStayMin: number | null };

export type ZoneReportStats =
  | { suppressed: true }
  | {
      suppressed: false;
      count: number;
      reporters: number;
      avgRating: number | null;
      bySpecies: { species: string; count: number; avgRating: number | null }[];
    };

export type ZoneDailyActivity = {
  date: string;
  visits: number | null;
  reports: number | null;
};

export type ZoneAnalytics = {
  zoneId: string;
  zoneName: string | null;
  window: AnalyticsWindow;
  asOf: string;
  minUsers: number;
  visits: ZoneVisitStats;
  reports: ZoneReportStats;
  daily: ZoneDailyActivity[];
};

export class AnalyticsReadError extends Error {
  constructor(readonly failure: ApiFailure) {
    super(`the analytics could not be read (${failure.kind})`);
    this.name = 'AnalyticsReadError';
  }
}

export type AnalyticsApi = {
  mine(params?: { days?: number; top?: number }): Promise<MyAnalytics>;
  forZone(zoneId: string, params?: { days?: number }): Promise<ZoneAnalytics>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const num = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
const str = (value: unknown): string | null => (typeof value === 'string' ? value : null);

function parseWindow(value: unknown): AnalyticsWindow | null {
  if (!isRecord(value)) return null;
  const days = num(value.days);
  const from = str(value.from);
  const to = str(value.to);
  const timezone = value.timezone === 'Europe/Helsinki' ? 'Europe/Helsinki' : null;
  if (days === null || !from || !to || !timezone) return null;
  return { days, from, to, timezone };
}

export function parseMyAnalytics(body: unknown): MyAnalytics | null {
  if (!isRecord(body)) return null;
  const window = parseWindow(body.window);
  if (!window) return null;
  if (!isRecord(body.visits) || !isRecord(body.zones_visited) || !isRecord(body.reports))
    return null;
  if (!Array.isArray(body.daily)) return null;

  const visits = body.visits as Record<string, unknown>;
  const zonesVisited = body.zones_visited as Record<string, unknown>;
  const reports = body.reports as Record<string, unknown>;

  const top = Array.isArray(zonesVisited.top)
    ? zonesVisited.top.flatMap((entry) => {
        if (!isRecord(entry)) return [];
        const zoneId = str(entry.zone_id);
        const visitsCount = num(entry.visits);
        const medianStay = num(entry.median_stay_min);
        const lastVisitAt = str(entry.last_visit_at);
        if (!zoneId || visitsCount === null || medianStay === null || !lastVisitAt) return [];
        return [
          {
            zoneId,
            zoneName: str(entry.zone_name),
            visits: visitsCount,
            medianStayMin: medianStay,
            lastVisitAt,
          },
        ];
      })
    : [];

  const bySpecies = Array.isArray(reports.by_species)
    ? reports.by_species.flatMap((entry) => {
        if (!isRecord(entry)) return [];
        const species = str(entry.species);
        const count = num(entry.count);
        if (!species || count === null) return [];
        return [{ species, count, avgRating: num(entry.avg_rating) }];
      })
    : [];

  const daily = body.daily.flatMap((entry) => {
    if (!isRecord(entry)) return [];
    const date = str(entry.date);
    const v = num(entry.visits);
    const stay = num(entry.stay_min);
    const r = num(entry.reports);
    if (!date || v === null || stay === null || r === null) return [];
    return [{ date, visits: v, stayMin: stay, reports: r }];
  });

  const zonesCount = num(zonesVisited.count);
  const visitsCount = num(visits.count);
  const totalStay = num(visits.total_stay_min);
  if (zonesCount === null || visitsCount === null || totalStay === null) return null;

  return {
    window,
    visits: {
      count: visitsCount,
      totalStayMin: totalStay,
      medianStayMin: num(visits.median_stay_min),
      longestStayMin: num(visits.longest_stay_min),
    },
    zonesVisited: { count: zonesCount, top },
    reports: { count: num(reports.count) ?? 0, bySpecies },
    daily,
  };
}

export function parseZoneAnalytics(body: unknown): ZoneAnalytics | null {
  if (!isRecord(body)) return null;
  const window = parseWindow(body.window);
  if (!window) return null;
  const zoneId = str(body.zone_id);
  const asOf = str(body.as_of);
  const minUsers = num(body.min_users);
  if (!zoneId || !asOf || minUsers === null) return null;
  if (!isRecord(body.visits) || !isRecord(body.reports)) return null;
  if (!Array.isArray(body.daily)) return null;

  const visits = body.visits as Record<string, unknown>;
  const reports = body.reports as Record<string, unknown>;

  let zoneVisits: ZoneVisitStats;
  if (visits.suppressed === true) {
    zoneVisits = { suppressed: true };
  } else if (visits.suppressed === false) {
    const count = num(visits.count);
    const visitors = num(visits.visitors);
    if (count === null || visitors === null) return null;
    zoneVisits = { suppressed: false, count, visitors, medianStayMin: num(visits.median_stay_min) };
  } else {
    return null;
  }

  let zoneReports: ZoneReportStats;
  if (reports.suppressed === true) {
    zoneReports = { suppressed: true };
  } else if (reports.suppressed === false) {
    const count = num(reports.count);
    const reporters = num(reports.reporters);
    const avgRating = reports.avg_rating === null ? null : num(reports.avg_rating);
    if (count === null || reporters === null) return null;
    const bySpecies = Array.isArray(reports.by_species)
      ? reports.by_species.flatMap((entry) => {
          if (!isRecord(entry)) return [];
          const species = str(entry.species);
          // A zone's per-species rows count under `reports`; the caller's own use `count`.
          const c = num(entry.reports);
          if (!species || c === null) return [];
          return [
            {
              species,
              count: c,
              avgRating: entry.avg_rating === null ? null : num(entry.avg_rating),
            },
          ];
        })
      : [];
    zoneReports = { suppressed: false, count, reporters, avgRating, bySpecies };
  } else {
    return null;
  }

  const daily = body.daily.flatMap((entry) => {
    if (!isRecord(entry)) return [];
    const date = str(entry.date);
    if (!date) return [];
    const v = entry.visits;
    const r = entry.reports;
    const visitsVal = v === null ? null : num(v);
    const reportsVal = r === null ? null : num(r);
    if (v !== null && visitsVal === null) return [];
    if (r !== null && reportsVal === null) return [];
    return [{ date, visits: visitsVal, reports: reportsVal }];
  });

  return {
    zoneId,
    zoneName: str(body.zone_name),
    window,
    asOf,
    minUsers,
    visits: zoneVisits,
    reports: zoneReports,
    daily,
  };
}

export function createAnalyticsApi({ client }: { client: ApiClient }): AnalyticsApi {
  return {
    async mine(params) {
      const result = await client.request({
        method: 'GET',
        path: '/me/analytics',
        query: { days: params?.days, top: params?.top },
        parse: parseMyAnalytics,
      });
      if (!result.ok) throw new AnalyticsReadError(result.error);
      return result.data;
    },

    async forZone(zoneId, params) {
      const result = await client.request({
        method: 'GET',
        path: `/analytics/zones/${encodeURIComponent(zoneId)}`,
        query: { days: params?.days },
        parse: parseZoneAnalytics,
      });
      if (!result.ok) throw new AnalyticsReadError(result.error);
      return result.data;
    },
  };
}
