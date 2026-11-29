import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PoolClient, QueryResultRow } from 'pg';
import { DbService } from '../db/db.service';
import { EnqueueResult, JobsService } from '../jobs/jobs.service';
import { SpeciesService } from '../species/species.service';
import { AnalyticsQueryDto } from './dto/analytics-query.dto';
import { AuditQueryDto } from './dto/audit-query.dto';
import { JobsQueryDto } from './dto/jobs-query.dto';
import { RecomputeDto } from './dto/recompute.dto';
import { ReportVerdict } from './dto/report-verdict.dto';
import { todayInHelsinki } from '../common/dates';
import { ReportsQueryDto } from './dto/reports-query.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import {
  MIN_TRUST_REASON_LENGTH,
  clampTrust,
  trustAfterVerdict,
  type TrustVerdict,
} from './trust-policy';
import { UsersQueryDto } from './dto/users-query.dto';
import { ZoneSort, ZonesQueryDto } from './dto/zones-query.dto';
import type { OperationsHealth } from './operations-health';
import { OperationsHealthService } from '../operations/operations-health.service';

const ZONE_ORDER: Record<ZoneSort, string> = {
  name: 'z.name ASC NULLS LAST, z.h3 ASC',
  score: 'best_score DESC NULLS LAST, z.name ASC NULLS LAST',
  updated: 'latest_computed_at DESC NULLS LAST, z.name ASC NULLS LAST',
  reports: 'reports_total DESC, z.name ASC NULLS LAST',
};

const LEASE_FALLBACK_MS = 5 * 60 * 1000;
const STUCK_AFTER_MS = 2 * 60 * 1000;
const ADMIN_HIDDEN_FLAG = 'admin_hidden';

interface ZoneOverviewRow extends QueryResultRow {
  zones_total: number;
  zones_scored: number;
  score_rows: number;
  latest_score_at: Date | null;
  stale_scores: number;
}

interface UserOverviewRow extends QueryResultRow {
  total: number;
  pickers: number;
  admins: number;
  buyers: number;
  new_last_7d: number;
}

interface ReportOverviewRow extends QueryResultRow {
  total: number;
  last_24h: number;
  last_7d: number;
}

interface VisitOverviewRow extends QueryResultRow {
  total: number;
  accepted: number;
  rejected: number;
  last_24h: number;
  last_7d: number;
}

interface JobOverviewRow extends QueryResultRow {
  queued: number;
  running: number;
  done: number;
  failed: number;
  done_7d: number;
  failed_7d: number;
  oldest_queued_at: Date | null;
  overdue: number;
  stuck: number;
  expired_leases: number;
}

interface ZoneListRow extends QueryResultRow {
  id: string;
  h3: string;
  name: string | null;
  forest_type: string | null;
  area_km2: number | null;
  lat: number | null;
  lng: number | null;
  species_scored: number;
  best_score: number | null;
  latest_computed_at: Date | null;
  reports_total: number;
}

interface ZoneRow extends QueryResultRow {
  id: string;
  h3: string;
  h3_parent6: string | null;
  name: string | null;
  forest_type: string | null;
  fertility_class: string | null;
  area_km2: number | null;
  source_version: string | null;
  built_at: Date | null;
  lat: number | null;
  lng: number | null;
}

interface ZoneScoreRow extends QueryResultRow {
  species: string;
  score: number;
  confidence: 'high' | 'medium' | 'low';
  ripeness: 'unripe' | 'ripening' | 'ripe' | 'past' | 'off_season';
  s_reports: number | null;
  s_model: number | null;
  n_eff: number | null;
  band_width: number | null;
  explanation: Record<string, unknown>;
  computed_at: Date;
}

interface ZoneSpeciesRow extends QueryResultRow {
  species: string;
  suitability: number;
  rules_version: string | null;
}

interface ZoneReportRow extends QueryResultRow {
  id: string;
  species: string;
  rating: number;
  visit_id: string | null;
  user_id: string | null;
  user_email: string | null;
  user_nickname: string | null;
  user_deleted: boolean | null;
  trust: number;
  flags: string[];
  created_at: Date;
}

interface ZoneVisitRow extends QueryResultRow {
  id: string;
  status: 'accepted' | 'rejected';
  manual: boolean;
  started_at: Date;
  ended_at: Date;
  duration_s: number;
  user_email: string | null;
}

interface ZoneJobRow extends QueryResultRow {
  id: string;
  type: string;
  status: string;
  attempts: number;
  created_at: Date;
  finished_at: Date | null;
  last_error: string | null;
}

interface JobRow extends QueryResultRow {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  dedupe_key: string | null;
  status: 'queued' | 'running' | 'done' | 'failed';
  attempts: number;
  run_at: Date;
  locked_at: Date | null;
  worker_id: string | null;
  heartbeat_at: Date | null;
  lease_expires_at: Date | null;
  recovered_at: Date | null;
  recovery_count: number;
  finished_at: Date | null;
  last_error: string | null;
  created_at: Date;
}

interface ReportRow extends QueryResultRow {
  id: string;
  zone_id: string;
  zone_name: string | null;
  zone_h3: string;
  species: string;
  rating: number;
  user_id: string | null;
  user_email: string | null;
  user_nickname: string | null;
  user_deleted: boolean | null;
  trust: number;
  flags: string[];
  created_at: Date;
}

interface UserRow extends QueryResultRow {
  id: string;
  email: string;
  nickname: string | null;
  role: 'picker' | 'buyer' | 'admin';
  lang: 'fi' | 'en';
  privacy_level: 'private' | 'shared' | 'public';
  email_verified_at: Date | null;
  created_at: Date;
  trust: number;
  reports_total: number;
  visits_total: number;
  last_sign_in: Date | null;
}

interface UserDetailRow extends UserRow {
  background_location: boolean;
  alert_radius_km: number;
  species_interest: string[];
}

interface UserSessionRow extends QueryResultRow {
  id: string;
  created_at: Date;
  expires_at: Date;
  user_agent: string | null;
}

interface UserReportRow extends QueryResultRow {
  id: string;
  zone_id: string;
  zone_name: string | null;
  zone_h3: string;
  species: string;
  rating: number;
  flags: string[];
  created_at: Date;
}

interface UserVisitRow extends QueryResultRow {
  id: string;
  zone_id: string | null;
  zone_name: string | null;
  zone_h3: string | null;
  status: string;
  manual: boolean;
  started_at: Date;
  duration_s: number;
}

interface AuditRow extends QueryResultRow {
  id: string;
  actor_id: string | null;
  actor_email: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  detail: Record<string, unknown>;
  request_id: string | null;
  reason: string | null;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  outcome: 'success' | 'failure';
  ip: string | null;
  user_agent: string | null;
  created_at: Date;
}

interface AuditIntegrity {
  reason?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  outcome?: 'success' | 'failure';
  ip?: string | null;
  userAgent?: string | null;
}

interface CountRow extends QueryResultRow {
  total: number;
}

interface SpeciesStatsRow extends QueryResultRow {
  code: string;
  name_en: string;
  name_fi: string;
  colour: string;
  zones_supported: number;
  zones_scored: number;
  avg_score: string | null;
  high_confidence: number;
  reports_7d: number;
}

interface DistributionRow extends QueryResultRow {
  species: string;
  bucket: number;
  count: number;
}

interface DailyCountRow extends QueryResultRow {
  date: string;
  count: number;
}

interface DailyJobRow extends QueryResultRow {
  date: string;
  done: number;
  failed: number;
}

interface JobStatusRow extends QueryResultRow {
  status: string;
  count: number;
  stuck: number;
}

interface TopZoneRow extends QueryResultRow {
  id: string;
  name: string | null;
  h3: string;
  reports_7d: number;
  avg_rating: string | null;
}

function asIso(value: Date | string | null): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function asDate(value: Date | string | null): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function asNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function dayKeys(days: number): string[] {
  const today = new Date();
  const midnight = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate(),
  );
  return Array.from({ length: days }, (_, index) => {
    const day = new Date(midnight);
    day.setUTCDate(day.getUTCDate() - (days - 1 - index));
    return day.toISOString().slice(0, 10);
  });
}

@Injectable()
export class AdminService {
  constructor(
    private readonly database: DbService,
    private readonly jobs: JobsService,
    private readonly species: SpeciesService,
    private readonly operationsHealthService: OperationsHealthService,
  ) {}

  async overview(): Promise<Record<string, unknown>> {
    const [
      zoneStats,
      userStats,
      reportStats,
      visitStats,
      jobStats,
      species,
      recentActivity,
    ] = await Promise.all([
      this.database.pool.query<ZoneOverviewRow>(
        `SELECT
           (SELECT count(*) FROM zones)::int AS zones_total,
           (SELECT count(DISTINCT zone_id) FROM zone_scores_current)::int AS zones_scored,
           (SELECT count(*) FROM zone_scores_current)::int AS score_rows,
           (SELECT max(computed_at) FROM zone_scores_current) AS latest_score_at,
           (SELECT count(*) FROM zone_scores_current
             WHERE computed_at < now() - interval '24 hours')::int AS stale_scores`,
      ),
      this.database.pool.query<UserOverviewRow>(
        `SELECT count(*)::int AS total,
                count(*) FILTER (WHERE role = 'picker')::int AS pickers,
                count(*) FILTER (WHERE role = 'admin')::int AS admins,
                count(*) FILTER (WHERE role = 'buyer')::int AS buyers,
                count(*) FILTER (WHERE created_at >= now() - interval '7 days')::int AS new_last_7d
         FROM users WHERE deleted_at IS NULL`,
      ),
      this.database.pool.query<ReportOverviewRow>(
        `SELECT count(*)::int AS total,
                count(*) FILTER (WHERE created_at >= now() - interval '24 hours')::int AS last_24h,
                count(*) FILTER (WHERE created_at >= now() - interval '7 days')::int AS last_7d
         FROM reports`,
      ),
      this.database.pool.query<VisitOverviewRow>(
        `SELECT count(*)::int AS total,
                count(*) FILTER (WHERE status = 'accepted')::int AS accepted,
                count(*) FILTER (WHERE status = 'rejected')::int AS rejected,
                count(*) FILTER (WHERE created_at >= now() - interval '24 hours')::int AS last_24h,
                count(*) FILTER (WHERE created_at >= now() - interval '7 days')::int AS last_7d
         FROM visits`,
      ),
      this.database.pool.query<JobOverviewRow>(
        `SELECT count(*) FILTER (WHERE status = 'queued')::int AS queued,
                count(*) FILTER (WHERE status = 'running')::int AS running,
                count(*) FILTER (WHERE status = 'done')::int AS done,
                count(*) FILTER (WHERE status = 'failed')::int AS failed,
                count(*) FILTER (WHERE status = 'done'
                  AND finished_at >= now() - interval '7 days')::int AS done_7d,
                count(*) FILTER (WHERE status = 'failed'
                  AND finished_at >= now() - interval '7 days')::int AS failed_7d,
                min(run_at) FILTER (WHERE status = 'queued') AS oldest_queued_at,
                (SELECT count(*) FROM jobs
                  WHERE status = 'queued'
                    AND run_at < now() - interval '15 minutes')::int AS overdue,
                count(*) FILTER (
                  WHERE status = 'running'
                    AND COALESCE(
                      lease_expires_at,
                      locked_at + interval '5 minutes',
                      created_at + interval '5 minutes'
                    ) <= now()
                )::int AS expired_leases,
                count(*) FILTER (
                  WHERE status = 'running'
                    AND (
                      COALESCE(
                        lease_expires_at,
                        locked_at + interval '5 minutes',
                        created_at + interval '5 minutes'
                      ) <= now()
                      OR heartbeat_at IS NULL
                      OR heartbeat_at < now() - interval '2 minutes'
                    )
                )::int AS stuck
         FROM jobs`,
      ),
      this.species.list(),
      this.recentAudit(8),
    ]);

    const zones = zoneStats.rows[0];
    const coverage =
      zones.zones_total === 0
        ? 0
        : Math.round((zones.zones_scored / zones.zones_total) * 1000) / 10;

    return {
      generated_at: new Date().toISOString(),
      zones: {
        total: zones.zones_total,
        scored: zones.zones_scored,
        score_rows: zones.score_rows,
        coverage_pct: coverage,
        latest_score_at: asIso(zones.latest_score_at),
        stale_scores: zones.stale_scores,
      },
      users: userStats.rows[0],
      reports: reportStats.rows[0],
      visits: visitStats.rows[0],
      jobs: {
        ...jobStats.rows[0],
        oldest_queued_at: asIso(jobStats.rows[0].oldest_queued_at),
        stuck: Number(jobStats.rows[0].stuck),
        expired_leases: Number(jobStats.rows[0].expired_leases),
      },
      species: species.species,
      recent_activity: recentActivity,
    };
  }

  operationsHealth(now: Date = new Date()): Promise<OperationsHealth> {
    return this.operationsHealthService.operationsHealth(now);
  }

  async listZones(query: ZonesQueryDto): Promise<Record<string, unknown>> {
    const q = (query.q ?? '').trim();
    const species = (query.species ?? '').trim() || null;
    const offset = (query.page - 1) * query.page_size;
    const orderBy = ZONE_ORDER[query.sort];

    const [total, rows] = await Promise.all([
      this.database.pool.query<CountRow>(
        `SELECT count(*)::int AS total
         FROM zones z
         WHERE ($1 = '' OR z.name ILIKE '%' || $1 || '%'
                OR z.h3::text ILIKE $1 || '%' OR z.id::text = $1)
           AND ($2::text IS NULL OR EXISTS (
             SELECT 1 FROM zone_scores_current c
             WHERE c.zone_id = z.id AND c.species = $2))`,
        [q, species],
      ),
      this.database.pool.query<ZoneListRow>(
        `SELECT z.id, z.h3, z.name, z.forest_type,
                z.area_km2::float8 AS area_km2,
                ST_Y(z.centroid) AS lat, ST_X(z.centroid) AS lng,
                count(c.species)::int AS species_scored,
                max(c.score)::int AS best_score,
                max(c.computed_at) AS latest_computed_at,
                (SELECT count(*) FROM reports r
                 WHERE r.zone_id = z.id AND cardinality(r.flags) = 0)::int AS reports_total
         FROM zones z
         LEFT JOIN zone_scores_current c
           ON c.zone_id = z.id AND ($2::text IS NULL OR c.species = $2)
         WHERE ($1 = '' OR z.name ILIKE '%' || $1 || '%'
                OR z.h3::text ILIKE $1 || '%' OR z.id::text = $1)
           AND ($2::text IS NULL OR EXISTS (
             SELECT 1 FROM zone_scores_current c2
             WHERE c2.zone_id = z.id AND c2.species = $2))
         GROUP BY z.id
         ORDER BY ${orderBy}
         LIMIT $3 OFFSET $4`,
        [q, species, query.page_size, offset],
      ),
    ]);

    return {
      zones: rows.rows.map((row) => this.mapZoneListRow(row)),
      page: query.page,
      page_size: query.page_size,
      total: total.rows[0].total,
    };
  }

  async getZone(id: string): Promise<Record<string, unknown>> {
    const zoneResult = await this.database.pool.query<ZoneRow>(
      `SELECT z.id, z.h3, z.h3_parent6, z.name, z.forest_type,
              z.fertility_class, z.area_km2::float8 AS area_km2,
              z.source_version, z.built_at,
              ST_Y(z.centroid) AS lat, ST_X(z.centroid) AS lng
       FROM zones z WHERE z.id = $1`,
      [id],
    );
    const zone = zoneResult.rows[0];
    if (!zone) throw new NotFoundException('Zone not found.');

    const [scores, speciesFit, reports, visits, jobs] = await Promise.all([
      this.database.pool.query<ZoneScoreRow>(
        `SELECT species, score, confidence, ripeness, s_reports, s_model,
                n_eff, band_width, explanation, computed_at
         FROM zone_scores_current WHERE zone_id = $1 ORDER BY species`,
        [id],
      ),
      this.database.pool.query<ZoneSpeciesRow>(
        `SELECT species, suitability::float8 AS suitability, rules_version
         FROM zone_species WHERE zone_id = $1 ORDER BY species`,
        [id],
      ),
      this.database.pool.query<ZoneReportRow>(
        `SELECT r.id, r.species, r.rating, r.visit_id, r.user_id,
                u.email AS user_email, u.nickname AS user_nickname,
                (u.deleted_at IS NOT NULL) AS user_deleted,
                COALESCE(t.trust, 0.5)::float8 AS trust,
                r.flags,
                r.created_at
         FROM reports r
         LEFT JOIN users u ON u.id = r.user_id
         LEFT JOIN user_trust t ON t.user_id = r.user_id
         WHERE r.zone_id = $1
         ORDER BY r.created_at DESC LIMIT 20`,
        [id],
      ),
      this.database.pool.query<ZoneVisitRow>(
        `SELECT v.id, v.status, v.manual, v.started_at, v.ended_at,
                v.duration_s, u.email AS user_email
         FROM visits v LEFT JOIN users u ON u.id = v.user_id
         WHERE v.zone_id = $1
         ORDER BY v.started_at DESC LIMIT 20`,
        [id],
      ),
      this.database.pool.query<ZoneJobRow>(
        `SELECT id, type, status, attempts, created_at, finished_at, last_error
         FROM jobs WHERE payload->>'zone_id' = $1
         ORDER BY created_at DESC LIMIT 10`,
        [id],
      ),
    ]);

    return {
      id: zone.id,
      h3: zone.h3,
      h3_parent6: zone.h3_parent6,
      name: zone.name,
      forest_type: zone.forest_type,
      fertility_class: zone.fertility_class,
      area_km2: asNumber(zone.area_km2),
      source_version: zone.source_version,
      built_at: asIso(zone.built_at),
      centroid:
        zone.lat === null || zone.lng === null
          ? null
          : { lat: Number(zone.lat), lng: Number(zone.lng) },
      scores: scores.rows.map((score) => ({
        species: score.species,
        score: Number(score.score),
        confidence: score.confidence,
        ripeness: score.ripeness,
        s_reports: asNumber(score.s_reports),
        s_model: asNumber(score.s_model),
        n_eff: asNumber(score.n_eff),
        band_width: asNumber(score.band_width),
        explanation: score.explanation,
        computed_at: asIso(score.computed_at),
      })),
      species_fit: speciesFit.rows.map((fit) => ({
        species: fit.species,
        suitability: Number(fit.suitability),
        rules_version: fit.rules_version,
      })),
      reports: reports.rows.map((report) => ({
        id: report.id,
        species: report.species,
        rating: Number(report.rating),
        visit_id: report.visit_id,
        user_id: report.user_id,
        user_email: report.user_email,
        user_nickname: report.user_nickname,
        user_deleted: Boolean(report.user_deleted),
        trust: Number(report.trust),
        flags: report.flags ?? [],
        hidden: (report.flags ?? []).length > 0,
        admin_hidden: (report.flags ?? []).includes(ADMIN_HIDDEN_FLAG),
        created_at: asIso(report.created_at),
      })),
      visits: visits.rows.map((visit) => ({
        id: visit.id,
        status: visit.status,
        manual: visit.manual,
        started_at: asIso(visit.started_at),
        ended_at: asIso(visit.ended_at),
        duration_s: Number(visit.duration_s),
        user_email: visit.user_email,
      })),
      jobs: jobs.rows.map((job) => ({
        id: Number(job.id),
        type: job.type,
        status: job.status,
        attempts: Number(job.attempts),
        created_at: asIso(job.created_at),
        finished_at: asIso(job.finished_at),
        last_error: job.last_error,
      })),
    };
  }

  async listJobs(query: JobsQueryDto): Promise<Record<string, unknown>> {
    const status = query.status ?? null;
    const type = (query.type ?? '').trim() || null;
    const offset = (query.page - 1) * query.page_size;

    const [total, rows, statusRows] = await Promise.all([
      this.database.pool.query<CountRow>(
        `SELECT count(*)::int AS total FROM jobs
         WHERE ($1::text IS NULL OR status = $1)
           AND ($2::text IS NULL OR type = $2)`,
        [status, type],
      ),
      this.database.pool.query<JobRow>(
        `SELECT id, type, payload, dedupe_key, status, attempts, run_at,
                locked_at, worker_id, heartbeat_at, lease_expires_at,
                recovered_at, recovery_count, finished_at, last_error, created_at
         FROM jobs
         WHERE ($1::text IS NULL OR status = $1)
           AND ($2::text IS NULL OR type = $2)
         ORDER BY created_at DESC
         LIMIT $3 OFFSET $4`,
        [status, type, query.page_size, offset],
      ),
      this.database.pool.query<JobStatusRow>(
        `SELECT status, count(*)::int AS count,
                count(*) FILTER (
                  WHERE status = 'running'
                    AND (
                      COALESCE(
                        lease_expires_at,
                        locked_at + interval '5 minutes',
                        created_at + interval '5 minutes'
                      ) <= now()
                      OR heartbeat_at IS NULL
                      OR heartbeat_at < now() - interval '2 minutes'
                    )
                )::int AS stuck
         FROM jobs GROUP BY status`,
      ),
    ]);

    const counts: Record<string, number> = {
      all: 0,
      queued: 0,
      running: 0,
      done: 0,
      failed: 0,
    };
    let stuckCount = 0;
    for (const row of statusRows.rows) {
      counts[row.status] = Number(row.count);
      counts.all += Number(row.count);
      stuckCount += Number(row.stuck);
    }

    return {
      jobs: rows.rows.map((job) => this.mapJobRow(job)),
      page: query.page,
      page_size: query.page_size,
      total: total.rows[0].total,
      counts,
      stuck_count: stuckCount,
    };
  }

  async retryJob(
    jobId: number,
    actorId: string,
    requestId: string,
    ip: string | null = null,
    userAgent: string | null = null,
    reason: string | null = null,
  ): Promise<Record<string, unknown>> {
    const client = await this.database.pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query<JobRow>(
        'SELECT id, type, payload, status, attempts FROM jobs WHERE id = $1 FOR UPDATE',
        [jobId],
      );
      const job = found.rows[0];
      if (!job) throw new NotFoundException('Job not found.');
      if (job.status === 'queued' || job.status === 'running') {
        throw new ConflictException({
          error: 'JOB_NOT_FINISHED',
          message: 'Only a finished job can be retried.',
        });
      }
      const result = await this.jobs.enqueue(
        job.type,
        job.payload,
        `retry:${jobId}`,
        client,
      );
      await this.recordAudit(
        client,
        actorId,
        'job.retry',
        'job',
        String(jobId),
        {
          type: job.type,
          previous_status: job.status,
          new_job_id: result.job_id,
          deduplicated: result.deduplicated,
        },
        requestId,
        {
          before: {
            status: job.status,
            attempts: Number(job.attempts),
          },
          after: {
            status: 'queued',
            job_id: result.job_id,
            deduplicated: result.deduplicated,
          },
          ip,
          userAgent,
          reason,
        },
      );
      await client.query('COMMIT');
      return { ...result, source_job_id: jobId };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async listReports(query: ReportsQueryDto): Promise<Record<string, unknown>> {
    const species = (query.species ?? '').trim() || null;
    const zoneId = query.zone_id ?? null;
    const reportId = query.report_id ?? null;
    const minRating = query.min_rating ?? null;
    const maxRating = query.max_rating ?? null;
    const maxTrust = query.max_trust ?? null;
    const visibility =
      query.visibility === 'visible' || query.visibility === 'hidden'
        ? query.visibility
        : null;
    const since = query.days
      ? new Date(Date.now() - query.days * 24 * 60 * 60 * 1000)
      : null;
    const offset = (query.page - 1) * query.page_size;
    const order = query.sort === 'oldest' ? 'ASC' : 'DESC';
    const filter = `WHERE ($1::text IS NULL OR r.species = $1)
                      AND ($2::uuid IS NULL OR r.zone_id = $2)
                      AND ($3::int IS NULL OR r.rating >= $3)
                      AND ($4::int IS NULL OR r.rating <= $4)
                      AND ($5::float8 IS NULL OR COALESCE(t.trust, 0.5) <= $5)
                      AND ($6::timestamptz IS NULL OR r.created_at >= $6)
                      AND ($7::text IS NULL
                        OR ($7 = 'visible' AND cardinality(r.flags) = 0)
                        OR ($7 = 'hidden' AND cardinality(r.flags) > 0))
                      AND ($8::uuid IS NULL OR r.id = $8)`;
    const filterParams = [
      species,
      zoneId,
      minRating,
      maxRating,
      maxTrust,
      since,
      visibility,
      reportId,
    ];

    const [total, rows] = await Promise.all([
      this.database.pool.query<CountRow>(
        `SELECT count(*)::int AS total
         FROM reports r
         LEFT JOIN user_trust t ON t.user_id = r.user_id
         ${filter}`,
        filterParams,
      ),
      this.database.pool.query<ReportRow>(
        `SELECT r.id, r.zone_id, z.name AS zone_name, z.h3 AS zone_h3,
                r.species, r.rating, r.user_id,
                u.email AS user_email, u.nickname AS user_nickname,
                (u.deleted_at IS NOT NULL) AS user_deleted,
                COALESCE(t.trust, 0.5)::float8 AS trust,
                r.flags,
                r.created_at
         FROM reports r
         JOIN zones z ON z.id = r.zone_id
         LEFT JOIN users u ON u.id = r.user_id
         LEFT JOIN user_trust t ON t.user_id = r.user_id
         ${filter}
         ORDER BY r.created_at ${order}
         LIMIT $9 OFFSET $10`,
        [...filterParams, query.page_size, offset],
      ),
    ]);

    return {
      reports: rows.rows.map((report) => ({
        id: report.id,
        zone_id: report.zone_id,
        zone_name: report.zone_name,
        zone_h3: report.zone_h3,
        species: report.species,
        rating: Number(report.rating),
        user_id: report.user_id,
        user_email: report.user_email,
        user_nickname: report.user_nickname,
        user_deleted: Boolean(report.user_deleted),
        trust: Number(report.trust),
        flags: report.flags ?? [],
        hidden: (report.flags ?? []).length > 0,
        admin_hidden: (report.flags ?? []).includes(ADMIN_HIDDEN_FLAG),
        created_at: asIso(report.created_at),
      })),
      page: query.page,
      page_size: query.page_size,
      total: total.rows[0].total,
    };
  }

  async setReportVerdict(
    reportId: string,
    verdict: ReportVerdict,
    reason: string,
    actorId: string,
    requestId: string,
    ip: string | null = null,
    userAgent: string | null = null,
  ): Promise<Record<string, unknown>> {
    if (verdict === 'confirm' || verdict === 'reject') {
      return this.judgeReport(
        reportId,
        verdict,
        reason,
        actorId,
        requestId,
        ip,
        userAgent,
      );
    }
    const client = await this.database.pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query<{
        id: string;
        zone_id: string;
        species: string;
        flags: string[];
      }>(
        'SELECT id, zone_id, species, flags FROM reports WHERE id = $1 FOR UPDATE',
        [reportId],
      );
      const report = found.rows[0];
      if (!report) throw new NotFoundException('Report not found.');

      const flags = report.flags ?? [];
      const isHidden = flags.includes(ADMIN_HIDDEN_FLAG);
      if (verdict === 'hide' && isHidden) {
        throw new ConflictException({
          error: 'REPORT_ALREADY_HIDDEN',
          message: 'This report is already hidden by an administrator.',
        });
      }
      if (verdict === 'restore' && !isHidden) {
        throw new ConflictException({
          error: 'REPORT_NOT_HIDDEN',
          message: 'This report is not hidden by an administrator.',
        });
      }

      const updated = await client.query<{ flags: string[] }>(
        `UPDATE reports
         SET flags = CASE
           WHEN $2::text = 'hide' THEN array_append(flags, $3::text)
           ELSE array_remove(flags, $3::text)
         END
         WHERE id = $1
         RETURNING flags`,
        [reportId, verdict, ADMIN_HIDDEN_FLAG],
      );
      const nextFlags = updated.rows[0]?.flags ?? [];
      const wasVisible = flags.length === 0;
      const isVisible = nextFlags.length === 0;
      const visibilityChanged = wasVisible !== isVisible;
      const job = visibilityChanged
        ? await this.jobs.enqueue(
            'recompute_zone_score',
            { zone_id: report.zone_id, species: report.species },
            `recompute:${report.zone_id}:${report.species}`,
            client,
          )
        : null;
      const analyticsJob = visibilityChanged
        ? await this.jobs.enqueue(
            'refresh_analytics',
            {},
            'refresh_analytics',
            client,
          )
        : null;

      await this.recordAudit(
        client,
        actorId,
        'report.visibility',
        'report',
        reportId,
        {
          verdict,
          zone_id: report.zone_id,
          species: report.species,
          job_id: job?.job_id ?? null,
          deduplicated: job?.deduplicated ?? false,
          analytics_job_id: analyticsJob?.job_id ?? null,
          analytics_deduplicated: analyticsJob?.deduplicated ?? false,
        },
        requestId,
        {
          before: { flags, hidden: flags.length > 0 },
          after: { flags: nextFlags, hidden: nextFlags.length > 0 },
          reason,
          ip,
          userAgent,
        },
      );
      await client.query('COMMIT');
      return {
        id: report.id,
        flags: nextFlags,
        hidden: nextFlags.length > 0,
        admin_hidden: nextFlags.includes(ADMIN_HIDDEN_FLAG),
        job_id: job?.job_id ?? null,
        deduplicated: job?.deduplicated ?? false,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /** Seeds a trust row at the neutral default, then reads it under a row lock. */
  private async lockTrust(client: PoolClient, userId: string): Promise<number> {
    await client.query(
      `INSERT INTO user_trust (user_id, trust)
       VALUES ($1, 0.5) ON CONFLICT (user_id) DO NOTHING`,
      [userId],
    );
    const row = await client.query<{ trust: number }>(
      'SELECT trust FROM user_trust WHERE user_id = $1 FOR UPDATE',
      [userId],
    );
    return clampTrust(Number(row.rows[0]?.trust ?? 0.5));
  }

  private requireTrustReason(reason: string): string {
    const trimmed = reason?.trim() ?? '';
    if (trimmed.length < MIN_TRUST_REASON_LENGTH) {
      throw new UnprocessableEntityException(
        `A reason of at least ${MIN_TRUST_REASON_LENGTH} characters is required.`,
      );
    }
    return trimmed;
  }

  /**
   * A `confirm` or `reject` verdict (ADR 0012): moves the reporter's trust by a fixed amount and,
   * for `reject`, hides the report. A report is judged once, and never edited.
   */
  private async judgeReport(
    reportId: string,
    verdict: TrustVerdict,
    rawReason: string,
    actorId: string,
    requestId: string,
    ip: string | null,
    userAgent: string | null,
  ): Promise<Record<string, unknown>> {
    const reason = this.requireTrustReason(rawReason);
    const client = await this.database.pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query<{
        id: string;
        zone_id: string;
        species: string;
        user_id: string | null;
        flags: string[];
      }>(
        `SELECT id, zone_id, species, user_id, flags
         FROM reports WHERE id = $1 FOR UPDATE`,
        [reportId],
      );
      const report = found.rows[0];
      if (!report) throw new NotFoundException('Report not found.');
      if (!report.user_id) {
        throw new ConflictException({
          error: 'REPORT_HAS_NO_REPORTER',
          message: 'The reporter of this report was anonymised.',
        });
      }
      const judged = await client.query(
        `SELECT 1 AS one FROM audit_log
         WHERE action = 'report.verdict' AND target_id = $1
           AND outcome = 'success' LIMIT 1`,
        [reportId],
      );
      if (judged.rows.length > 0) {
        throw new ConflictException({
          error: 'REPORT_ALREADY_JUDGED',
          message: 'This report already has a verdict.',
        });
      }

      const before = await this.lockTrust(client, report.user_id);
      const after = trustAfterVerdict(before, verdict);
      await client.query(
        'UPDATE user_trust SET trust = $2, updated_at = now() WHERE user_id = $1',
        [report.user_id, after],
      );

      const flags = report.flags ?? [];
      let nextFlags = flags;
      if (verdict === 'reject' && !flags.includes(ADMIN_HIDDEN_FLAG)) {
        const updated = await client.query<{ flags: string[] }>(
          `UPDATE reports SET flags = array_append(flags, $2::text)
           WHERE id = $1 RETURNING flags`,
          [reportId, ADMIN_HIDDEN_FLAG],
        );
        nextFlags = updated.rows[0]?.flags ?? [...flags, ADMIN_HIDDEN_FLAG];
      }
      const visibilityChanged =
        (flags.length === 0) !== (nextFlags.length === 0);

      const job = await this.jobs.enqueue(
        'recompute_zone_score',
        { zone_id: report.zone_id, species: report.species },
        `recompute:${report.zone_id}:${report.species}`,
        client,
      );
      if (visibilityChanged) {
        await this.jobs.enqueue(
          'refresh_analytics',
          {},
          'refresh_analytics',
          client,
        );
      }

      await this.recordAudit(
        client,
        actorId,
        'report.verdict',
        'report',
        reportId,
        {
          verdict,
          zone_id: report.zone_id,
          species: report.species,
          job_id: job.job_id,
          deduplicated: job.deduplicated,
        },
        requestId,
        {
          before: { trust: before, hidden: flags.length > 0 },
          after: { trust: after, hidden: nextFlags.length > 0 },
          reason,
          ip,
          userAgent,
        },
      );
      await client.query('COMMIT');
      return {
        id: report.id,
        verdict,
        trust_before: before,
        trust_after: after,
        flags: nextFlags,
        hidden: nextFlags.length > 0,
        admin_hidden: nextFlags.includes(ADMIN_HIDDEN_FLAG),
        job_id: job.job_id,
        deduplicated: job.deduplicated,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Sets a user's trust by hand (ADR 0012). Audited with before and after, and the zones the user
   * recently reported in are queued for a recompute, since scoring reads trust at that moment.
   */
  async setUserTrust(
    userId: string,
    trust: number,
    rawReason: string,
    actorId: string,
    requestId: string,
    ip: string | null = null,
    userAgent: string | null = null,
  ): Promise<Record<string, unknown>> {
    const reason = this.requireTrustReason(rawReason);
    const next = clampTrust(trust);
    const client = await this.database.pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query<{ id: string; email: string }>(
        `SELECT id, email FROM users
         WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
        [userId],
      );
      const user = found.rows[0];
      if (!user) throw new NotFoundException('Account not found.');

      const before = await this.lockTrust(client, userId);
      if (before === next) {
        await client.query('COMMIT');
        return {
          id: userId,
          trust: before,
          previous_trust: before,
          recompute_jobs: 0,
        };
      }

      await client.query(
        'UPDATE user_trust SET trust = $2, updated_at = now() WHERE user_id = $1',
        [userId, next],
      );
      const pairs = await client.query<{ zone_id: string; species: string }>(
        `SELECT DISTINCT zone_id, species FROM reports
         WHERE user_id = $1 AND cardinality(flags) = 0
           AND created_at >= now() - interval '60 days'
         LIMIT 200`,
        [userId],
      );
      for (const pair of pairs.rows) {
        await this.jobs.enqueue(
          'recompute_zone_score',
          { zone_id: pair.zone_id, species: pair.species },
          `recompute:${pair.zone_id}:${pair.species}`,
          client,
        );
      }
      await this.recordAudit(
        client,
        actorId,
        'user.trust',
        'user',
        userId,
        {
          email: user.email,
          from: before,
          to: next,
          recompute_jobs: pairs.rows.length,
        },
        requestId,
        {
          before: { trust: before },
          after: { trust: next },
          reason,
          ip,
          userAgent,
        },
      );
      await client.query('COMMIT');
      return {
        id: userId,
        trust: next,
        previous_trust: before,
        recompute_jobs: pairs.rows.length,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async listUsers(query: UsersQueryDto): Promise<Record<string, unknown>> {
    const q = (query.q ?? '').trim();
    const role = query.role ?? null;
    const offset = (query.page - 1) * query.page_size;
    const filter = `WHERE u.deleted_at IS NULL
                      AND ($1 = '' OR u.email ILIKE '%' || $1 || '%'
                        OR u.nickname ILIKE '%' || $1 || '%')
                      AND ($2::text IS NULL OR u.role = $2)`;

    const [total, rows] = await Promise.all([
      this.database.pool.query<CountRow>(
        `SELECT count(*)::int AS total FROM users u ${filter}`,
        [q, role],
      ),
      this.database.pool.query<UserRow>(
        `SELECT u.id, u.email, u.nickname, u.role, u.lang, u.privacy_level,
                u.email_verified_at, u.created_at,
                COALESCE(t.trust, 0.5)::float8 AS trust,
                (SELECT count(*) FROM reports r WHERE r.user_id = u.id)::int AS reports_total,
                (SELECT count(*) FROM visits v WHERE v.user_id = u.id)::int AS visits_total,
                (SELECT max(rt.created_at) FROM refresh_tokens rt
                  WHERE rt.user_id = u.id AND rt.revoked_at IS NULL) AS last_sign_in
         FROM users u
         LEFT JOIN user_trust t ON t.user_id = u.id
         ${filter}
         ORDER BY u.created_at DESC
         LIMIT $3 OFFSET $4`,
        [q, role, query.page_size, offset],
      ),
    ]);

    return {
      users: rows.rows.map((user) => ({
        id: user.id,
        email: user.email,
        nickname: user.nickname,
        role: user.role,
        lang: user.lang,
        privacy_level: user.privacy_level,
        email_verified_at: asIso(user.email_verified_at),
        created_at: asIso(user.created_at),
        trust: Number(user.trust),
        reports_total: Number(user.reports_total),
        visits_total: Number(user.visits_total),
        last_sign_in: asIso(user.last_sign_in),
      })),
      page: query.page,
      page_size: query.page_size,
      total: total.rows[0].total,
    };
  }

  async getUser(userId: string): Promise<Record<string, unknown>> {
    const userResult = await this.database.pool.query<UserDetailRow>(
      `SELECT u.id, u.email, u.nickname, u.role, u.lang, u.privacy_level,
              u.background_location, u.alert_radius_km, u.species_interest,
              u.email_verified_at, u.created_at,
              COALESCE(t.trust, 0.5)::float8 AS trust,
              (SELECT count(*) FROM reports r WHERE r.user_id = u.id)::int AS reports_total,
              (SELECT count(*) FROM visits v WHERE v.user_id = u.id)::int AS visits_total,
              (SELECT max(rt.created_at) FROM refresh_tokens rt
                WHERE rt.user_id = u.id) AS last_sign_in
       FROM users u
       LEFT JOIN user_trust t ON t.user_id = u.id
       WHERE u.id = $1 AND u.deleted_at IS NULL`,
      [userId],
    );
    const user = userResult.rows[0];
    if (!user) throw new NotFoundException('Account not found.');

    const [sessions, reports, visits, audit] = await Promise.all([
      this.database.pool.query<UserSessionRow>(
        `SELECT id, created_at, expires_at, user_agent
         FROM refresh_tokens
         WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now()
         ORDER BY created_at DESC LIMIT 20`,
        [userId],
      ),
      this.database.pool.query<UserReportRow>(
        `SELECT r.id, r.zone_id, z.name AS zone_name, z.h3 AS zone_h3,
                r.species, r.rating, r.flags,
                r.created_at
         FROM reports r JOIN zones z ON z.id = r.zone_id
         WHERE r.user_id = $1
         ORDER BY r.created_at DESC LIMIT 20`,
        [userId],
      ),
      this.database.pool.query<UserVisitRow>(
        `SELECT v.id, v.zone_id, z.name AS zone_name, z.h3 AS zone_h3,
                v.status, v.manual, v.started_at, v.duration_s
         FROM visits v LEFT JOIN zones z ON z.id = v.zone_id
         WHERE v.user_id = $1
         ORDER BY v.started_at DESC LIMIT 20`,
        [userId],
      ),
      this.database.pool.query<AuditRow>(
        `SELECT a.id, a.actor_id, u.email AS actor_email, a.action,
                a.target_type, a.target_id, a.detail, a.request_id,
                a.reason, a.before_data, a.after_data, a.outcome, a.ip,
                a.user_agent, a.created_at
         FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id
         WHERE a.target_type = 'user' AND a.target_id = $1
         ORDER BY a.created_at DESC LIMIT 20`,
        [userId],
      ),
    ]);

    return {
      id: user.id,
      email: user.email,
      nickname: user.nickname,
      role: user.role,
      lang: user.lang,
      privacy_level: user.privacy_level,
      background_location: Boolean(user.background_location),
      alert_radius_km: Number(user.alert_radius_km),
      species_interest: user.species_interest ?? [],
      email_verified_at: asIso(user.email_verified_at),
      created_at: asIso(user.created_at),
      trust: Number(user.trust),
      reports_total: Number(user.reports_total),
      visits_total: Number(user.visits_total),
      last_sign_in: asIso(user.last_sign_in),
      sessions: sessions.rows.map((session) => ({
        id: session.id,
        created_at: asIso(session.created_at),
        expires_at: asIso(session.expires_at),
        user_agent: session.user_agent,
      })),
      reports: reports.rows.map((report) => ({
        id: report.id,
        zone_id: report.zone_id,
        zone_name: report.zone_name,
        zone_h3: report.zone_h3,
        species: report.species,
        rating: Number(report.rating),
        flags: report.flags ?? [],
        hidden: (report.flags ?? []).length > 0,
        admin_hidden: (report.flags ?? []).includes(ADMIN_HIDDEN_FLAG),
        created_at: asIso(report.created_at),
      })),
      visits: visits.rows.map((visit) => ({
        id: visit.id,
        zone_id: visit.zone_id,
        zone_name: visit.zone_name,
        zone_h3: visit.zone_h3,
        status: visit.status,
        manual: Boolean(visit.manual),
        started_at: asIso(visit.started_at),
        duration_s: Number(visit.duration_s),
      })),
      audit: audit.rows.map((row) => this.mapAuditRow(row)),
    };
  }

  async revokeSessions(
    userId: string,
    reasonInput: string,
    actorId: string,
    requestId: string,
    ip: string | null = null,
    userAgent: string | null = null,
  ): Promise<Record<string, unknown>> {
    const reason = reasonInput.trim();
    if (reason.length < 3) {
      throw new UnprocessableEntityException('A reason is required.');
    }
    const client = await this.database.pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query<{ id: string; email: string }>(
        `SELECT id, email FROM users
         WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
        [userId],
      );
      const user = found.rows[0];
      if (!user) throw new NotFoundException('Account not found.');
      const revoked = await client.query<{ id: string }>(
        `UPDATE refresh_tokens SET revoked_at = now()
         WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now()
         RETURNING id`,
        [userId],
      );
      const revokedCount = revoked.rows.length;
      await this.recordAudit(
        client,
        actorId,
        'user.sessions_revoke',
        'user',
        userId,
        { email: user.email, revoked_count: revokedCount, reason },
        requestId,
        {
          reason,
          before: { active_sessions: revokedCount },
          after: { active_sessions: 0, revoked_count: revokedCount },
          ip,
          userAgent,
        },
      );
      await client.query('COMMIT');
      return { user_id: userId, revoked_count: revokedCount };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async updateUserRole(
    userId: string,
    input: UpdateRoleDto,
    actorId: string,
    requestId: string,
    ip: string | null = null,
    userAgent: string | null = null,
  ): Promise<Record<string, unknown>> {
    const reason = input.reason?.trim() ?? '';
    if (reason.length < 3) {
      throw new UnprocessableEntityException('A reason is required.');
    }
    const client = await this.database.pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query<{
        id: string;
        email: string;
        role: 'picker' | 'buyer' | 'admin';
      }>(
        `SELECT id, email, role FROM users
         WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
        [userId],
      );
      const user = found.rows[0];
      if (!user) throw new NotFoundException('Account not found.');
      if (userId === actorId && input.role !== 'admin') {
        throw new ConflictException({
          error: 'SELF_DEMOTION_NOT_ALLOWED',
          message: 'You cannot remove your own admin role.',
        });
      }
      if (user.role !== input.role) {
        await client.query('UPDATE users SET role = $2 WHERE id = $1', [
          userId,
          input.role,
        ]);
        await this.recordAudit(
          client,
          actorId,
          'user.role',
          'user',
          userId,
          { email: user.email, from: user.role, to: input.role, reason },
          requestId,
          {
            reason,
            before: { role: user.role },
            after: { role: input.role },
            ip,
            userAgent,
          },
        );
      }
      await client.query('COMMIT');
      return { id: user.id, email: user.email, role: input.role };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async analytics(query: AnalyticsQueryDto): Promise<Record<string, unknown>> {
    const days = query.days;
    const keys = dayKeys(days);
    const [
      reports,
      visits,
      signups,
      jobs,
      speciesStats,
      distribution,
      topZones,
      jobStatus,
    ] = await Promise.all([
      this.dailyCounts('reports', days),
      this.dailyCounts('visits', days),
      this.dailyCounts('users', days),
      this.dailyJobs(days),
      this.database.pool.query<SpeciesStatsRow>(
        `SELECT s.code, s.name_en, s.name_fi, s.colour,
                (SELECT count(*) FROM zone_species zs
                  WHERE zs.species = s.code AND zs.suitability > 0)::int AS zones_supported,
                (SELECT count(*) FROM zone_scores_current c
                  WHERE c.species = s.code)::int AS zones_scored,
                (SELECT round(avg(c.score)::numeric, 1) FROM zone_scores_current c
                  WHERE c.species = s.code) AS avg_score,
                (SELECT count(*) FROM zone_scores_current c
                  WHERE c.species = s.code AND c.confidence = 'high')::int AS high_confidence,
                (SELECT count(*) FROM reports r
                  WHERE r.species = s.code
                    AND cardinality(r.flags) = 0
                    AND r.created_at >= now() - interval '7 days')::int AS reports_7d
         FROM species s ORDER BY s.code`,
      ),
      this.database.pool.query<DistributionRow>(
        `SELECT species, LEAST(width_bucket(score, 0, 100, 10), 10) AS bucket,
                count(*)::int AS count
         FROM zone_scores_current
         GROUP BY species, bucket
         ORDER BY species, bucket`,
      ),
      this.database.pool.query<TopZoneRow>(
        `SELECT z.id, z.name, z.h3, count(r.id)::int AS reports_7d,
                round(avg(r.rating)::numeric, 1) AS avg_rating
         FROM reports r JOIN zones z ON z.id = r.zone_id
         WHERE r.created_at >= now() - interval '7 days'
           AND cardinality(r.flags) = 0
         GROUP BY z.id
         ORDER BY reports_7d DESC, avg_rating DESC
         LIMIT 5`,
      ),
      this.database.pool.query<JobStatusRow>(
        `SELECT status, count(*)::int AS count FROM jobs GROUP BY status`,
      ),
    ]);

    const speciesRows = speciesStats.rows;
    const buckets = new Map<string, number[]>();
    for (const species of speciesRows) {
      buckets.set(
        species.code,
        Array.from({ length: 10 }, () => 0),
      );
    }
    for (const row of distribution.rows) {
      const list = buckets.get(row.species);
      const index = Math.min(Math.max(row.bucket - 1, 0), 9);
      if (list) list[index] += Number(row.count);
    }

    const jobStatusCounts: Record<string, number> = {
      queued: 0,
      running: 0,
      done: 0,
      failed: 0,
    };
    for (const row of jobStatus.rows) {
      jobStatusCounts[row.status] = Number(row.count);
    }

    return {
      days,
      reports_daily: keys.map((date) => ({
        date,
        count: reports.get(date) ?? 0,
      })),
      visits_daily: keys.map((date) => ({
        date,
        count: visits.get(date) ?? 0,
      })),
      signups_daily: keys.map((date) => ({
        date,
        count: signups.get(date) ?? 0,
      })),
      jobs_daily: keys.map((date) => ({
        date,
        done: jobs.done.get(date) ?? 0,
        failed: jobs.failed.get(date) ?? 0,
      })),
      job_status: jobStatusCounts,
      species_stats: speciesRows.map((species) => ({
        species: species.code,
        name_en: species.name_en,
        name_fi: species.name_fi,
        colour: species.colour,
        zones_supported: Number(species.zones_supported),
        zones_scored: Number(species.zones_scored),
        avg_score: asNumber(species.avg_score),
        high_confidence: Number(species.high_confidence),
        high_confidence_pct:
          Number(species.zones_scored) === 0
            ? 0
            : Math.round(
                (Number(species.high_confidence) /
                  Number(species.zones_scored)) *
                  1000,
              ) / 10,
        reports_7d: Number(species.reports_7d),
      })),
      score_distribution: speciesRows.map((species) => ({
        species: species.code,
        buckets: (buckets.get(species.code) ?? []).map((count, index) => ({
          min: index * 10,
          max: index === 9 ? 100 : index * 10 + 9,
          count,
        })),
      })),
      top_zones: topZones.rows.map((zone) => ({
        id: zone.id,
        name: zone.name,
        h3: zone.h3,
        reports_7d: Number(zone.reports_7d),
        avg_rating: asNumber(zone.avg_rating),
      })),
    };
  }

  async listAudit(query: AuditQueryDto): Promise<Record<string, unknown>> {
    const q = (query.q ?? '').trim();
    const targetType = query.target_type ?? null;
    const targetId = (query.target_id ?? '').trim() || null;
    const actor = (query.actor ?? '').trim();
    const action = (query.action ?? '').trim();
    const auditRequestId = (query.request_id ?? '').trim();
    const outcome = query.outcome ?? null;
    const since = query.days
      ? new Date(Date.now() - query.days * 24 * 60 * 60 * 1000)
      : null;
    const offset = (query.page - 1) * query.page_size;
    const filter = `WHERE ($1 = ''
                      OR a.action ILIKE '%' || $1 || '%'
                      OR a.target_id::text ILIKE '%' || $1 || '%'
                      OR a.request_id::text ILIKE '%' || $1 || '%'
                      OR a.reason ILIKE '%' || $1 || '%'
                      OR u.email ILIKE '%' || $1 || '%')
                    AND ($2::text IS NULL OR a.target_type = $2)
                    AND ($3::timestamptz IS NULL OR a.created_at >= $3)
                    AND ($4 = '' OR u.email ILIKE '%' || $4 || '%')
                    AND ($5 = '' OR a.action ILIKE '%' || $5 || '%')
                    AND ($6 = '' OR a.request_id::text ILIKE '%' || $6 || '%')
                    AND ($7::text IS NULL OR a.outcome = $7)
                    AND ($8::text IS NULL OR a.target_id = $8)`;
    const filterParams = [
      q,
      targetType,
      since,
      actor,
      action,
      auditRequestId,
      outcome,
      targetId,
    ];

    const [total, rows] = await Promise.all([
      this.database.pool.query<CountRow>(
        `SELECT count(*)::int AS total
         FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id
         ${filter}`,
        filterParams,
      ),
      this.database.pool.query<AuditRow>(
        `SELECT a.id, a.actor_id, u.email AS actor_email, a.action,
                a.target_type, a.target_id, a.detail, a.request_id,
                a.reason, a.before_data, a.after_data, a.outcome, a.ip,
                a.user_agent, a.created_at
         FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id
         ${filter}
         ORDER BY a.created_at DESC
         LIMIT $9 OFFSET $10`,
        [...filterParams, query.page_size, offset],
      ),
    ]);
    return {
      entries: rows.rows.map((row) => this.mapAuditRow(row)),
      page: query.page,
      page_size: query.page_size,
      total: total.rows[0].total,
    };
  }

  async recompute(
    input: RecomputeDto,
    actorId: string,
    requestId: string,
    ip: string | null = null,
    userAgent: string | null = null,
  ): Promise<EnqueueResult> {
    if (Boolean(input.species) !== Boolean(input.zone_id)) {
      throw new UnprocessableEntityException(
        'zone_id and species must be supplied together.',
      );
    }
    if (input.zone_id) {
      if (!input.species) {
        throw new UnprocessableEntityException(
          'zone_id and species must be supplied together.',
        );
      }
      const zone = await this.database.pool.query(
        'SELECT 1 FROM zones WHERE id = $1',
        [input.zone_id],
      );
      if (!zone.rowCount) throw new NotFoundException('Zone not found.');
      if (input.species) await this.species.validate(input.species);
      return this.enqueueWithAudit(
        'recompute_zone_score',
        {
          zone_id: input.zone_id,
          species: input.species,
        },
        `recompute:${input.zone_id}:${input.species}`,
        actorId,
        requestId,
        {
          zone_id: input.zone_id,
          species: input.species,
        },
        ip,
        userAgent,
        input.reason?.trim() || null,
      );
    }
    const date = todayInHelsinki();
    return this.enqueueWithAudit(
      'score_zones_daily',
      { date, offset: 0 },
      `daily:${date}:0`,
      actorId,
      requestId,
      {},
      ip,
      userAgent,
      input.reason?.trim() || null,
    );
  }

  async enqueueAnalyticsRefresh(
    actorId: string,
    requestId: string,
    ip: string | null = null,
    userAgent: string | null = null,
  ): Promise<EnqueueResult> {
    const client = await this.database.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await this.jobs.enqueue(
        'refresh_analytics',
        {},
        'refresh_analytics',
        client,
      );
      await this.recordAudit(
        client,
        actorId,
        'analytics.refresh',
        'analytics',
        'mv_zone_daily',
        { job_id: result.job_id, deduplicated: result.deduplicated },
        requestId,
        {
          before: result.deduplicated
            ? { status: 'queued', job_id: result.job_id }
            : { status: 'none', job_id: null },
          after: {
            status: 'queued',
            job_id: result.job_id,
            deduplicated: result.deduplicated,
          },
          ip,
          userAgent,
        },
      );
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private async enqueueWithAudit(
    type: string,
    payload: Record<string, unknown>,
    dedupeKey: string,
    actorId: string,
    requestId: string,
    detail: Record<string, unknown>,
    ip: string | null,
    userAgent: string | null,
    reason: string | null = null,
  ): Promise<EnqueueResult> {
    const client = await this.database.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await this.jobs.enqueue(type, payload, dedupeKey, client);
      await this.recordAudit(
        client,
        actorId,
        'scores.recompute',
        'scores',
        typeof payload.zone_id === 'string' ? payload.zone_id : null,
        { ...detail, job_id: result.job_id, deduplicated: result.deduplicated },
        requestId,
        {
          before: result.deduplicated
            ? { status: 'queued', job_id: result.job_id }
            : { status: 'none', job_id: null },
          after: {
            status: 'queued',
            job_id: result.job_id,
            deduplicated: result.deduplicated,
          },
          ip,
          userAgent,
          reason,
        },
      );
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private async recordAudit(
    client: PoolClient,
    actorId: string,
    action: string,
    targetType: string,
    targetId: string | null,
    detail: Record<string, unknown>,
    requestId: string,
    integrity: AuditIntegrity = {},
  ): Promise<void> {
    await client.query(
      `INSERT INTO audit_log
         (actor_id, action, target_type, target_id, detail, request_id,
          reason, before_data, after_data, outcome, ip, user_agent)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8::jsonb, $9::jsonb,
               $10, $11, $12)`,
      [
        actorId,
        action,
        targetType,
        targetId,
        JSON.stringify(detail),
        requestId,
        integrity.reason ?? null,
        integrity.before ? JSON.stringify(integrity.before) : null,
        integrity.after ? JSON.stringify(integrity.after) : null,
        integrity.outcome ?? 'success',
        integrity.ip ?? null,
        integrity.userAgent ?? null,
      ],
    );
  }

  private async recentAudit(limit: number): Promise<unknown[]> {
    const rows = await this.database.pool.query<AuditRow>(
      `SELECT a.id, a.actor_id, u.email AS actor_email, a.action,
              a.target_type, a.target_id, a.detail, a.request_id,
              a.reason, a.before_data, a.after_data, a.outcome, a.ip,
              a.user_agent, a.created_at
       FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id
       ORDER BY a.created_at DESC LIMIT $1`,
      [limit],
    );
    return rows.rows.map((row) => this.mapAuditRow(row));
  }

  private mapJobRow(
    job: JobRow,
    now: Date = new Date(),
  ): Record<string, unknown> {
    const heartbeat = asDate(job.heartbeat_at);
    const lease = asDate(job.lease_expires_at);
    const locked = asDate(job.locked_at);
    const created = asDate(job.created_at);
    const leaseDeadline =
      lease ??
      (locked
        ? new Date(locked.getTime() + LEASE_FALLBACK_MS)
        : created
          ? new Date(created.getTime() + LEASE_FALLBACK_MS)
          : null);
    const running = job.status === 'running';
    const leaseExpired =
      running &&
      leaseDeadline !== null &&
      leaseDeadline.getTime() <= now.getTime();
    const heartbeatAge =
      heartbeat === null
        ? null
        : Math.max(0, Math.floor((now.getTime() - heartbeat.getTime()) / 1000));
    const stuck =
      running &&
      (leaseExpired ||
        heartbeatAge === null ||
        heartbeatAge * 1000 > STUCK_AFTER_MS);
    const stuckSince = heartbeat ?? locked ?? created;
    const stuckFor =
      stuck && stuckSince
        ? Math.max(0, Math.floor((now.getTime() - stuckSince.getTime()) / 1000))
        : null;

    return {
      id: Number(job.id),
      type: job.type,
      payload: job.payload,
      dedupe_key: job.dedupe_key,
      status: job.status,
      attempts: Number(job.attempts),
      run_at: asIso(job.run_at),
      locked_at: asIso(job.locked_at),
      worker_id: job.worker_id,
      heartbeat_at: asIso(job.heartbeat_at),
      lease_expires_at: asIso(job.lease_expires_at),
      recovered_at: asIso(job.recovered_at),
      recovery_count: Number(job.recovery_count ?? 0),
      finished_at: asIso(job.finished_at),
      last_error: job.last_error,
      created_at: asIso(job.created_at),
      lease_expired: leaseExpired,
      heartbeat_age_seconds: heartbeatAge,
      stuck,
      stuck_for_seconds: stuckFor,
    };
  }

  private mapAuditRow(row: AuditRow): Record<string, unknown> {
    return {
      id: Number(row.id),
      actor_id: row.actor_id,
      actor_email: row.actor_email,
      action: row.action,
      target_type: row.target_type,
      target_id: row.target_id,
      detail: row.detail,
      request_id: row.request_id,
      reason: row.reason,
      before_data: row.before_data,
      after_data: row.after_data,
      outcome: row.outcome,
      ip: row.ip,
      user_agent: row.user_agent,
      created_at: asIso(row.created_at),
    };
  }

  private mapZoneListRow(row: ZoneListRow): Record<string, unknown> {
    return {
      id: row.id,
      h3: row.h3,
      name: row.name,
      forest_type: row.forest_type,
      area_km2: asNumber(row.area_km2),
      centroid:
        row.lat === null || row.lng === null
          ? null
          : { lat: Number(row.lat), lng: Number(row.lng) },
      species_scored: Number(row.species_scored),
      best_score: asNumber(row.best_score),
      latest_computed_at: asIso(row.latest_computed_at),
      reports_total: Number(row.reports_total),
    };
  }

  private async dailyCounts(
    table: 'reports' | 'visits' | 'users',
    days: number,
  ): Promise<Map<string, number>> {
    const deleted = table === 'users' ? 'AND deleted_at IS NULL' : '';
    const result = await this.database.pool.query<DailyCountRow>(
      `SELECT to_char((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD') AS date,
              count(*)::int AS count
       FROM ${table}
       WHERE created_at >= now() - make_interval(days => $1) ${deleted}
       GROUP BY 1 ORDER BY 1`,
      [days],
    );
    return new Map(result.rows.map((row) => [row.date, Number(row.count)]));
  }

  private async dailyJobs(
    days: number,
  ): Promise<{ done: Map<string, number>; failed: Map<string, number> }> {
    const result = await this.database.pool.query<DailyJobRow>(
      `SELECT to_char((finished_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD') AS date,
              count(*) FILTER (WHERE status = 'done')::int AS done,
              count(*) FILTER (WHERE status = 'failed')::int AS failed
       FROM jobs
       WHERE finished_at >= now() - make_interval(days => $1)
       GROUP BY 1 ORDER BY 1`,
      [days],
    );
    return {
      done: new Map(result.rows.map((row) => [row.date, Number(row.done)])),
      failed: new Map(result.rows.map((row) => [row.date, Number(row.failed)])),
    };
  }
}
