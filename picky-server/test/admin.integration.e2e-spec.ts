import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureApp } from '../src/configure-app';
import type { AdminMap } from '../src/admin/admin-map.service';
import {
  PRODUCTION_CONFIRMATION_HEADER,
  PRODUCTION_CONFIRMATION_PHRASE,
  PRODUCTION_CONFIRMATION_REQUIRED,
} from '../src/admin/production-confirmation.guard';
import {
  startAdminIntegrationDatabase,
  resetAdminFixtures,
  type AdminFixtures,
  type AdminIntegrationDatabase,
} from './helpers/admin-integration-db';

jest.setTimeout(120_000);

type AdminMethod = 'get' | 'post' | 'patch';

interface AdminRoute {
  method: AdminMethod;
  path: string;
  status: number;
  body?: Record<string, unknown>;
}

interface ModerationReport {
  id: string;
  species: string;
  rating: number;
  user_email: string;
  trust: number;
  flags?: string[];
  hidden?: boolean;
  admin_hidden?: boolean;
}

interface ModerationListResponse {
  total: number;
  reports: ModerationReport[];
}

interface ZoneDetailResponse {
  reports: ModerationReport[];
}

interface RevokeSessionsResponse {
  user_id: string;
  revoked_count: number;
}

interface ProblemResponse {
  error: { code: string };
}

interface RetryResponse {
  job_id: number;
  status: string;
  deduplicated: boolean;
  source_job_id?: number;
}

interface ReportVerdictResponse {
  id: string;
  flags: string[];
  hidden: boolean;
  admin_hidden: boolean;
  job_id: number | null;
  deduplicated: boolean;
}

interface AuditEntryResponse {
  id: number;
  actor_id: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  reason: string | null;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  detail: Record<string, unknown>;
  outcome: 'success' | 'failure';
}

interface AuditListResponse {
  total: number;
  entries: AuditEntryResponse[];
}

interface AnalyticsRefreshResponse {
  job_id: number;
  status: 'queued';
  deduplicated: boolean;
}

interface JobListResponse {
  total: number;
  stuck_count: number;
  jobs: Array<{
    id: number;
    status: string;
    attempts: number;
    last_error: string | null;
    worker_id: string | null;
    heartbeat_at: string | null;
    lease_expires_at: string | null;
    recovered_at: string | null;
    recovery_count: number;
    lease_expired: boolean;
    heartbeat_age_seconds: number | null;
    stuck: boolean;
    stuck_for_seconds: number | null;
  }>;
}

interface OperationsHealthResponse {
  checks: Array<{
    id: string;
    status: string;
    value: string;
    detail: string;
  }>;
}

interface AuditIntegrityRow {
  actor_id: string | null;
  reason: string | null;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  outcome: 'success' | 'failure';
  detail: Record<string, unknown>;
  request_id: string | null;
}

/**
 * The suite covers moderation visibility (hide/restore), the trust editor and the trust
 * verdicts (confirm/reject, ADR 0012). Queue coverage is limited to the retry/dedupe/conflict
 * paths that the current jobs schema implements; lease/reaper tests arrive with P0.2.
 */
describe('Admin API against PostGIS (integration)', () => {
  let app: INestApplication<App>;
  let database: AdminIntegrationDatabase;
  let jwt: JwtService;
  let fixtures: AdminFixtures;
  let adminToken: string;
  let pickerToken: string;

  function adminRoutes(f: AdminFixtures): AdminRoute[] {
    return [
      { method: 'get', path: '/api/v1/admin/overview', status: 200 },
      { method: 'get', path: '/api/v1/admin/operations/health', status: 200 },
      { method: 'get', path: '/api/v1/admin/operations/alerts', status: 200 },
      { method: 'get', path: '/api/v1/admin/map', status: 200 },
      { method: 'get', path: '/api/v1/admin/zones', status: 200 },
      {
        method: 'get',
        path: `/api/v1/admin/zones/${f.zoneId}`,
        status: 200,
      },
      { method: 'get', path: '/api/v1/admin/jobs', status: 200 },
      { method: 'get', path: '/api/v1/admin/reports', status: 200 },
      {
        method: 'post',
        path: `/api/v1/admin/reports/${f.lowReportId}/verdict`,
        status: 200,
        body: { verdict: 'hide', reason: 'authorization matrix' },
      },
      { method: 'get', path: '/api/v1/admin/users', status: 200 },
      {
        method: 'get',
        path: `/api/v1/admin/users/${f.pickerId}`,
        status: 200,
      },
      { method: 'get', path: '/api/v1/admin/analytics', status: 200 },
      { method: 'get', path: '/api/v1/admin/audit', status: 200 },
      {
        method: 'post',
        path: '/api/v1/admin/analytics/refresh',
        status: 202,
      },
      {
        method: 'post',
        path: `/api/v1/admin/jobs/${f.failedJobId}/retry`,
        status: 202,
        body: {},
      },
      {
        method: 'post',
        path: `/api/v1/admin/users/${f.pickerId}/revoke-sessions`,
        status: 200,
        body: { reason: 'authorization matrix' },
      },
      {
        method: 'patch',
        path: `/api/v1/admin/users/${f.targetId}/role`,
        status: 200,
        body: { role: 'buyer', reason: 'authorization matrix' },
      },
      {
        method: 'patch',
        path: `/api/v1/admin/users/${f.targetId}/trust`,
        status: 200,
        body: { trust: 0.7, reason: 'authorization matrix check' },
      },
      {
        method: 'post',
        path: '/api/v1/admin/scores/recompute',
        status: 202,
        body: {},
      },
    ];
  }

  function sendRoute(
    method: AdminMethod,
    path: string,
    token?: string,
    body?: Record<string, unknown>,
  ) {
    const server = app.getHttpServer();
    const req =
      method === 'get'
        ? request(server).get(path)
        : method === 'post'
          ? request(server).post(path)
          : request(server).patch(path);
    if (token) req.set('Authorization', `Bearer ${token}`);
    if (body !== undefined) req.send(body);
    return req;
  }

  beforeAll(async () => {
    database = await startAdminIntegrationDatabase();
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = database.connectionString;
    process.env.DB_SSL = 'disable';
    process.env.JWT_SECRET = 'test-secret-with-at-least-thirty-two-characters';
    process.env.DEV_AUTH_BYPASS = 'false';
    process.env.THROTTLE_DISABLED = 'true';
    process.env.CORS_ORIGINS =
      'http://localhost:5173,http://127.0.0.1:5173,http://localhost:8081';

    // AppModule loads ConfigModule at import time. Import it only after the container
    // URL is in process.env, otherwise a local .env would win over the throwaway DB.
    const { AppModule } = await import('../src/app.module');
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    jwt = app.get(JwtService);
    adminToken = jwt.sign({
      sub: '00000000-0000-4000-8000-0000000000a1',
      role: 'admin',
    });
    pickerToken = jwt.sign({
      sub: '00000000-0000-4000-8000-0000000000b1',
      role: 'picker',
    });
  });

  beforeEach(async () => {
    fixtures = await resetAdminFixtures(database.pool);
  });

  afterAll(async () => {
    if (app) await app.close();
    if (database) {
      await database.pool.end();
      await database.container.stop();
    }
  });

  it('rejects anonymous requests on every admin route', async () => {
    for (const route of adminRoutes(fixtures)) {
      const response = await sendRoute(
        route.method,
        route.path,
        undefined,
        route.body,
      );
      expect(response.status).toBe(401);
    }
  });

  it('rejects a picker on every admin route', async () => {
    for (const route of adminRoutes(fixtures)) {
      const response = await sendRoute(
        route.method,
        route.path,
        pickerToken,
        route.body,
      );
      expect(response.status).toBe(403);
    }
  });

  it('serves every admin route to an admin and never caches the response', async () => {
    for (const route of adminRoutes(fixtures)) {
      const response = await sendRoute(
        route.method,
        route.path,
        adminToken,
        route.body,
      );
      expect(response.status).toBe(route.status);
      expect(response.headers['cache-control']).toBe('no-store');
    }
  });

  it('requires the typed production confirmation for admin mutations', async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const denied = await request(app.getHttpServer())
        .post('/api/v1/admin/scores/recompute')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({})
        .expect(403);
      expect((denied.body as ProblemResponse).error.code).toBe(
        PRODUCTION_CONFIRMATION_REQUIRED,
      );

      await request(app.getHttpServer())
        .post('/api/v1/admin/scores/recompute')
        .set('Authorization', `Bearer ${adminToken}`)
        .set(PRODUCTION_CONFIRMATION_HEADER, PRODUCTION_CONFIRMATION_PHRASE)
        .send({})
        .expect(202);
    } finally {
      if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousNodeEnv;
    }
  });

  it('deduplicates and audits analytics refresh requests', async () => {
    const first = await request(app.getHttpServer())
      .post('/api/v1/admin/analytics/refresh')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('x-request-id', 'analytics-refresh-test')
      .expect(202);
    const second = await request(app.getHttpServer())
      .post('/api/v1/admin/analytics/refresh')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(202);

    const firstBody = first.body as AnalyticsRefreshResponse;
    const secondBody = second.body as AnalyticsRefreshResponse;
    expect(firstBody).toMatchObject({
      status: 'queued',
      deduplicated: false,
    });
    expect(secondBody).toMatchObject({
      job_id: firstBody.job_id,
      status: 'queued',
      deduplicated: true,
    });
    const audit = await database.pool.query<AuditIntegrityRow>(
      `SELECT actor_id, detail, request_id, outcome
       FROM audit_log
       WHERE action = 'analytics.refresh' AND target_id = 'mv_zone_daily'
       ORDER BY created_at`,
    );
    expect(audit.rows).toHaveLength(2);
    expect(audit.rows[0]).toMatchObject({
      actor_id: fixtures.adminId,
      request_id: 'analytics-refresh-test',
      outcome: 'success',
      detail: {
        job_id: firstBody.job_id,
        deduplicated: false,
      },
    });
    expect(audit.rows[1].detail).toMatchObject({
      job_id: firstBody.job_id,
      deduplicated: true,
    });
  });

  it('rejects malformed and expired tokens', async () => {
    const server = app.getHttpServer();
    await request(server)
      .get('/api/v1/admin/overview')
      .set('Authorization', 'Bearer not-a-jwt')
      .expect(401);

    const expired = jwt.sign(
      {
        sub: fixtures.adminId,
        role: 'admin',
      },
      { expiresIn: -1 },
    );
    await request(server)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${expired}`)
      .expect(401);
  });

  it('allows the configured console origin and rejects a foreign origin', async () => {
    const server = app.getHttpServer();
    const allowed = await request(server)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Origin', 'http://localhost:5173')
      .expect(200);
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );

    const denied = await request(server)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Origin', 'https://evil.example')
      .expect(200);
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('returns every zone as a map spot with its centroid, score and bounds', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/admin/map')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.headers['cache-control']).toBe('no-store');
    const map = response.body as AdminMap;
    expect(map).toMatchObject({
      species: null,
      total: 1,
      truncated: false,
      bounds: { min_lat: 62.2, min_lng: 25.7, max_lat: 62.2, max_lng: 25.7 },
    });
    expect(map.spots).toEqual([
      expect.objectContaining({
        id: fixtures.zoneId,
        name: 'Laajavuori',
        h3: '8811964d9dfffff',
        lat: 62.2,
        lng: 25.7,
        species_scored: 2,
        reports_total: 2,
      }),
    ]);
    expect(map.spots[0].best_score).toBe(80);

    const filtered = await request(app.getHttpServer())
      .get('/api/v1/admin/map')
      .query({ species: 'cloudberry' })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(filtered.body).toMatchObject({
      species: 'cloudberry',
      total: 0,
      bounds: null,
      spots: [],
    });
  });

  it('answers a route the API does not serve with ROUTE_NOT_FOUND', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/admin/not-a-route')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);

    expect((response.body as { error: { code: string } }).error.code).toBe(
      'ROUTE_NOT_FOUND',
    );
  });

  it('reads moderation reports with species, rating, trust and age filters', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/admin/reports')
      .query({
        species: 'bilberry',
        max_rating: 2,
        max_trust: 0.5,
        days: 7,
      })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const body = response.body as ModerationListResponse;
    expect(body.total).toBe(1);
    expect(body.reports).toHaveLength(1);
    const [report] = body.reports;
    expect(report).toMatchObject({
      id: fixtures.lowReportId,
      species: 'bilberry',
      rating: 2,
      user_email: 'picker@example.com',
    });
    expect(report.trust).toBeCloseTo(0.4, 5);
    expect(JSON.stringify(body)).not.toContain('token_hash');
  });

  it('hides and restores a report without changing reporter trust', async () => {
    const server = app.getHttpServer();
    const publicPath = `/api/v1/zones/${fixtures.zoneId}/reports`;

    const before = await request(server)
      .get(publicPath)
      .query({ species: 'bilberry' })
      .set('Authorization', `Bearer ${pickerToken}`)
      .expect(200);
    expect((before.body as ModerationListResponse).reports).toHaveLength(1);

    const hidden = await request(server)
      .post(`/api/v1/admin/reports/${fixtures.lowReportId}/verdict`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('x-request-id', 'hide-report-test')
      .send({ verdict: 'hide', reason: 'The report shows the wrong species.' })
      .expect(200);
    const verdict = hidden.body as ReportVerdictResponse;
    expect(verdict).toMatchObject({
      id: fixtures.lowReportId,
      flags: ['admin_hidden'],
      hidden: true,
      admin_hidden: true,
      deduplicated: false,
    });
    expect(typeof verdict.job_id).toBe('number');

    const afterHide = await request(server)
      .get(publicPath)
      .query({ species: 'bilberry' })
      .set('Authorization', `Bearer ${pickerToken}`)
      .expect(200);
    expect((afterHide.body as ModerationListResponse).reports).toEqual([]);

    const adminList = await request(server)
      .get('/api/v1/admin/reports')
      .query({ species: 'bilberry' })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((adminList.body as ModerationListResponse).reports[0]).toMatchObject(
      {
        id: fixtures.lowReportId,
        flags: ['admin_hidden'],
        hidden: true,
        admin_hidden: true,
      },
    );

    const hiddenList = await request(server)
      .get('/api/v1/admin/reports')
      .query({ species: 'bilberry', visibility: 'hidden' })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((hiddenList.body as ModerationListResponse).reports).toHaveLength(1);

    const linkedReport = await request(server)
      .get('/api/v1/admin/reports')
      .query({ report_id: fixtures.lowReportId })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((linkedReport.body as ModerationListResponse).reports).toHaveLength(
      1,
    );
    expect(
      (linkedReport.body as ModerationListResponse).reports[0],
    ).toMatchObject({
      id: fixtures.lowReportId,
      admin_hidden: true,
    });

    const visibleList = await request(server)
      .get('/api/v1/admin/reports')
      .query({ species: 'bilberry', visibility: 'visible' })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((visibleList.body as ModerationListResponse).reports).toEqual([]);

    const job = await database.pool.query<{
      type: string;
      payload: Record<string, unknown>;
      status: string;
    }>(`SELECT type, payload, status FROM jobs WHERE dedupe_key = $1`, [
      `recompute:${fixtures.zoneId}:bilberry`,
    ]);
    expect(job.rows[0]).toMatchObject({
      type: 'recompute_zone_score',
      payload: { zone_id: fixtures.zoneId, species: 'bilberry' },
      status: 'queued',
    });

    const analyticsJob = await database.pool.query<{
      type: string;
      status: string;
    }>(`SELECT type, status FROM jobs WHERE dedupe_key = 'refresh_analytics'`);
    expect(analyticsJob.rows[0]).toMatchObject({
      type: 'refresh_analytics',
      status: 'queued',
    });

    const audit = await database.pool.query<
      AuditIntegrityRow & {
        action: string;
        target_id: string;
      }
    >(
      `SELECT action, target_id, actor_id, reason, before_data, after_data,
              outcome, detail, request_id
       FROM audit_log WHERE action = 'report.visibility' ORDER BY id`,
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]).toMatchObject({
      action: 'report.visibility',
      target_id: fixtures.lowReportId,
      actor_id: fixtures.adminId,
      reason: 'The report shows the wrong species.',
      before_data: { flags: [], hidden: false },
      after_data: { flags: ['admin_hidden'], hidden: true },
      outcome: 'success',
      request_id: 'hide-report-test',
    });
    expect(audit.rows[0].detail).toMatchObject({
      verdict: 'hide',
      zone_id: fixtures.zoneId,
      species: 'bilberry',
    });

    const duplicate = await request(server)
      .post(`/api/v1/admin/reports/${fixtures.lowReportId}/verdict`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ verdict: 'hide', reason: 'Trying to hide it twice.' })
      .expect(409);
    expect((duplicate.body as ProblemResponse).error.code).toBe(
      'REPORT_ALREADY_HIDDEN',
    );
    const refused = await database.pool.query<AuditIntegrityRow>(
      `SELECT actor_id, reason, outcome, detail, request_id
       FROM audit_log
       WHERE action = 'report.visibility' AND outcome = 'failure'`,
    );
    expect(refused.rows).toHaveLength(1);
    expect(refused.rows[0]).toMatchObject({
      actor_id: fixtures.adminId,
      reason: 'Trying to hide it twice.',
      outcome: 'failure',
      detail: { code: 'REPORT_ALREADY_HIDDEN', requested_verdict: 'hide' },
    });

    const restored = await request(server)
      .post(`/api/v1/admin/reports/${fixtures.lowReportId}/verdict`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('x-request-id', 'restore-report-test')
      .send({ verdict: 'restore', reason: 'Second look confirmed the report.' })
      .expect(200);
    const restoredVerdict = restored.body as ReportVerdictResponse;
    expect(restoredVerdict).toMatchObject({
      id: fixtures.lowReportId,
      flags: [],
      hidden: false,
      admin_hidden: false,
    });
    expect(typeof restoredVerdict.job_id).toBe('number');

    const afterRestore = await request(server)
      .get(publicPath)
      .query({ species: 'bilberry' })
      .set('Authorization', `Bearer ${pickerToken}`)
      .expect(200);
    expect((afterRestore.body as ModerationListResponse).reports).toHaveLength(
      1,
    );

    const history = await request(server)
      .get('/api/v1/admin/audit')
      .query({
        target_type: 'report',
        target_id: fixtures.lowReportId,
        action: 'report.visibility',
        page_size: 50,
      })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const historyBody = history.body as AuditListResponse;
    expect(historyBody.total).toBe(3);
    expect(historyBody.entries[0]).toMatchObject({
      actor_id: fixtures.adminId,
      action: 'report.visibility',
      target_type: 'report',
      target_id: fixtures.lowReportId,
      reason: 'Second look confirmed the report.',
      before_data: { flags: ['admin_hidden'], hidden: true },
      after_data: { flags: [], hidden: false },
      outcome: 'success',
    });
    expect(
      historyBody.entries.some((entry) => entry.outcome === 'failure'),
    ).toBe(true);

    const trust = await database.pool.query<{ trust: number }>(
      'SELECT trust FROM user_trust WHERE user_id = $1',
      [fixtures.pickerId],
    );
    expect(trust.rows[0].trust).toBeCloseTo(0.4, 5);
  });

  it('sets a user’s trust by hand, audits it and queues the score recompute', async () => {
    const server = app.getHttpServer();

    const response = await request(server)
      .patch(`/api/v1/admin/users/${fixtures.pickerId}/trust`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('x-request-id', 'trust-edit-test')
      .send({ trust: 0.7, reason: 'Restored after a manual review.' })
      .expect(200);
    expect(response.body).toMatchObject({
      id: fixtures.pickerId,
      trust: 0.7,
      previous_trust: 0.4,
      recompute_jobs: 1,
    });

    const stored = await database.pool.query<{ trust: number }>(
      'SELECT trust FROM user_trust WHERE user_id = $1',
      [fixtures.pickerId],
    );
    expect(stored.rows[0].trust).toBeCloseTo(0.7, 5);

    const job = await database.pool.query<{ type: string; status: string }>(
      'SELECT type, status FROM jobs WHERE dedupe_key = $1',
      [`recompute:${fixtures.zoneId}:bilberry`],
    );
    expect(job.rows[0]).toMatchObject({
      type: 'recompute_zone_score',
      status: 'queued',
    });

    const audit = await database.pool.query<AuditIntegrityRow>(
      `SELECT actor_id, reason, before_data, after_data, outcome, detail, request_id
       FROM audit_log WHERE action = 'user.trust' AND target_id = $1`,
      [fixtures.pickerId],
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]).toMatchObject({
      actor_id: fixtures.adminId,
      reason: 'Restored after a manual review.',
      before_data: { trust: 0.4 },
      after_data: { trust: 0.7 },
      outcome: 'success',
      request_id: 'trust-edit-test',
    });
  });

  it('refuses a trust outside 0 to 1, a short reason and an unknown account', async () => {
    const server = app.getHttpServer();
    const patch = (id: string, body: Record<string, unknown>) =>
      request(server)
        .patch(`/api/v1/admin/users/${id}/trust`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send(body);

    await patch(fixtures.pickerId, {
      trust: 1.5,
      reason: 'Far too trusting a value.',
    }).expect(422);
    await patch(fixtures.pickerId, { trust: 0.5, reason: 'too short' }).expect(
      422,
    );
    await patch('00000000-0000-4000-8000-0000000000ff', {
      trust: 0.5,
      reason: 'There is nobody with this id.',
    }).expect(404);

    const stored = await database.pool.query<{ trust: number }>(
      'SELECT trust FROM user_trust WHERE user_id = $1',
      [fixtures.pickerId],
    );
    expect(stored.rows[0].trust).toBeCloseTo(0.4, 5);
  });

  it('confirm raises and reject lowers the reporter’s trust, and a report is judged once', async () => {
    const server = app.getHttpServer();
    const judge = (reportId: string, verdict: string) =>
      request(server)
        .post(`/api/v1/admin/reports/${reportId}/verdict`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ verdict, reason: 'Compared with the photo evidence.' });
    const trustOf = async (userId: string) =>
      (
        await database.pool.query<{ trust: number }>(
          'SELECT trust FROM user_trust WHERE user_id = $1',
          [userId],
        )
      ).rows[0].trust;

    const confirmed = await judge(fixtures.lowReportId, 'confirm').expect(200);
    expect(confirmed.body).toMatchObject({
      id: fixtures.lowReportId,
      verdict: 'confirm',
      trust_before: 0.4,
      trust_after: 0.45,
      hidden: false,
    });
    expect(await trustOf(fixtures.pickerId)).toBeCloseTo(0.45, 5);

    const again = await judge(fixtures.lowReportId, 'reject').expect(409);
    expect((again.body as ProblemResponse).error.code).toBe(
      'REPORT_ALREADY_JUDGED',
    );
    expect(await trustOf(fixtures.pickerId)).toBeCloseTo(0.45, 5);

    const rejected = await judge(fixtures.highReportId, 'reject').expect(200);
    expect(rejected.body).toMatchObject({
      verdict: 'reject',
      trust_before: 0.9,
      trust_after: 0.8,
      hidden: true,
      admin_hidden: true,
    });
    expect(await trustOf(fixtures.targetId)).toBeCloseTo(0.8, 5);

    const publicReports = await request(server)
      .get(`/api/v1/zones/${fixtures.zoneId}/reports`)
      .query({ species: 'lingonberry' })
      .set('Authorization', `Bearer ${pickerToken}`)
      .expect(200);
    expect((publicReports.body as ModerationListResponse).reports).toEqual([]);

    const audit = await database.pool.query<AuditIntegrityRow>(
      `SELECT before_data, after_data, reason FROM audit_log
       WHERE action = 'report.verdict' AND outcome = 'success' ORDER BY id`,
    );
    expect(audit.rows).toHaveLength(2);
    expect(audit.rows[1]).toMatchObject({
      before_data: { trust: 0.9, hidden: false },
      after_data: { trust: 0.8, hidden: true },
      reason: 'Compared with the photo evidence.',
    });
  });

  it('shows reporter trust and evidence in the zone detail', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/v1/admin/zones/${fixtures.zoneId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const body = response.body as ZoneDetailResponse;
    expect(body.reports).toHaveLength(2);
    const lowReport = body.reports.find(
      (report) => report.id === fixtures.lowReportId,
    );
    expect(lowReport).toMatchObject({
      rating: 2,
      user_email: 'picker@example.com',
    });
    expect(lowReport?.trust).toBeCloseTo(0.4, 5);
  });

  it('revokes only active sessions and records the reason and count', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/v1/admin/users/${fixtures.pickerId}/revoke-sessions`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('x-request-id', 'revoke-sessions-test')
      .send({ reason: 'suspected compromise' })
      .expect(200);

    expect(response.body as RevokeSessionsResponse).toEqual({
      user_id: fixtures.pickerId,
      revoked_count: 1,
    });

    const tokens = await database.pool.query<{
      token_hash: string;
      revoked_at: Date | null;
    }>(
      `SELECT token_hash, revoked_at
       FROM refresh_tokens WHERE user_id = $1`,
      [fixtures.pickerId],
    );
    const byHash = new Map(
      tokens.rows.map((token) => [token.token_hash, token.revoked_at]),
    );
    expect(byHash.get('active-token')).not.toBeNull();
    expect(byHash.get('expired-token')).toBeNull();
    expect(byHash.get('revoked-token')).not.toBeNull();

    const audit = await database.pool.query<AuditIntegrityRow>(
      `SELECT actor_id, reason, before_data, after_data, outcome, detail, request_id
       FROM audit_log
       WHERE action = 'user.sessions_revoke' AND target_id = $1`,
      [fixtures.pickerId],
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]).toMatchObject({
      actor_id: fixtures.adminId,
      reason: 'suspected compromise',
      before_data: { active_sessions: 1 },
      after_data: { active_sessions: 0, revoked_count: 1 },
      outcome: 'success',
      request_id: 'revoke-sessions-test',
      detail: {
        reason: 'suspected compromise',
        revoked_count: 1,
      },
    });

    const again = await request(app.getHttpServer())
      .post(`/api/v1/admin/users/${fixtures.pickerId}/revoke-sessions`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'repeat revoke' })
      .expect(200);
    expect((again.body as RevokeSessionsResponse).revoked_count).toBe(0);
  });

  it('records role changes with a reason and explicit before/after evidence', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/users/${fixtures.targetId}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('x-request-id', 'role-change-test')
      .send({ role: 'buyer', reason: 'moved to the buying team' })
      .expect(200);

    const audit = await database.pool.query<AuditIntegrityRow>(
      `SELECT actor_id, reason, before_data, after_data, outcome, detail, request_id
       FROM audit_log
       WHERE action = 'user.role' AND target_id = $1`,
      [fixtures.targetId],
    );

    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]).toMatchObject({
      actor_id: fixtures.adminId,
      reason: 'moved to the buying team',
      before_data: { role: 'picker' },
      after_data: { role: 'buyer' },
      outcome: 'success',
      request_id: 'role-change-test',
    });

    const listed = await request(app.getHttpServer())
      .get('/api/v1/admin/audit')
      .query({
        actor: 'admin@example.com',
        action: 'user.role',
        request_id: 'role-change-test',
        outcome: 'success',
      })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const body = listed.body as {
      total: number;
      entries: Array<{
        reason: string | null;
        before_data: Record<string, unknown> | null;
        after_data: Record<string, unknown> | null;
        outcome: string;
      }>;
    };
    expect(body.total).toBe(1);
    expect(body.entries[0]).toMatchObject({
      reason: 'moved to the buying team',
      before_data: { role: 'picker' },
      after_data: { role: 'buyer' },
      outcome: 'success',
    });
  });

  it('refuses to remove the caller’s own admin role', async () => {
    const response = await request(app.getHttpServer())
      .patch(`/api/v1/admin/users/${fixtures.adminId}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'picker', reason: 'attempted self demotion' })
      .expect(409);

    expect((response.body as ProblemResponse).error.code).toBe(
      'SELF_DEMOTION_NOT_ALLOWED',
    );
    const role = await database.pool.query<{ role: string }>(
      'SELECT role FROM users WHERE id = $1',
      [fixtures.adminId],
    );
    expect(role.rows[0].role).toBe('admin');

    const audit = await database.pool.query<AuditIntegrityRow>(
      `SELECT actor_id, reason, before_data, after_data, outcome, detail
       FROM audit_log
       WHERE action = 'user.role' AND target_id = $1 AND outcome = 'failure'`,
      [fixtures.adminId],
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]).toMatchObject({
      actor_id: fixtures.adminId,
      reason: 'attempted self demotion',
      before_data: null,
      after_data: null,
      outcome: 'failure',
      detail: { code: 'SELF_DEMOTION_NOT_ALLOWED' },
    });
  });

  it('records a forbidden privileged attempt without changing the target', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/users/${fixtures.targetId}/role`)
      .set('Authorization', `Bearer ${pickerToken}`)
      .set('x-request-id', 'forbidden-role-attempt')
      .send({ role: 'admin', reason: 'trying to promote myself' })
      .expect(403);

    const audit = await database.pool.query<AuditIntegrityRow>(
      `SELECT actor_id, reason, before_data, after_data, outcome, detail, request_id
       FROM audit_log
       WHERE action = 'user.role' AND target_id = $1 AND outcome = 'failure'`,
      [fixtures.targetId],
    );

    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]).toMatchObject({
      actor_id: fixtures.pickerId,
      reason: 'trying to promote myself',
      before_data: null,
      after_data: null,
      outcome: 'failure',
      request_id: 'forbidden-role-attempt',
      detail: { code: 'FORBIDDEN' },
    });
  });

  it('validates the session revoke reason before changing anything', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/v1/admin/users/${fixtures.pickerId}/revoke-sessions`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'x' })
      .expect(422);

    expect((response.body as ProblemResponse).error.code).toBe(
      'VALIDATION_ERROR',
    );
    const tokens = await database.pool.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM refresh_tokens
       WHERE user_id = $1 AND revoked_at IS NOT NULL`,
      [fixtures.pickerId],
    );
    expect(tokens.rows[0].count).toBe(1);
  });

  it('retries a failed job once and deduplicates a repeat retry', async () => {
    const first = await request(app.getHttpServer())
      .post(`/api/v1/admin/jobs/${fixtures.failedJobId}/retry`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('x-request-id', 'retry-failed-job')
      .send({})
      .expect(202);

    const firstBody = first.body as RetryResponse;
    expect(firstBody).toMatchObject({
      status: 'queued',
      deduplicated: false,
      source_job_id: fixtures.failedJobId,
    });
    const queuedJobId = Number(firstBody.job_id);

    const queued = await database.pool.query<{
      status: string;
      type: string;
      dedupe_key: string;
    }>('SELECT status, type, dedupe_key FROM jobs WHERE id = $1', [
      queuedJobId,
    ]);
    expect(queued.rows[0]).toMatchObject({
      status: 'queued',
      type: 'recompute_all',
      dedupe_key: `retry:${fixtures.failedJobId}`,
    });

    const audit = await database.pool.query<{
      detail: Record<string, unknown>;
      reason: string | null;
      before_data: Record<string, unknown> | null;
      after_data: Record<string, unknown> | null;
      outcome: string;
    }>(
      `SELECT detail, reason, before_data, after_data, outcome FROM audit_log
       WHERE action = 'job.retry' AND target_id = $1`,
      [String(fixtures.failedJobId)],
    );
    expect(audit.rows[0].detail).toMatchObject({
      previous_status: 'failed',
      new_job_id: queuedJobId,
      deduplicated: false,
    });
    expect(audit.rows[0]).toMatchObject({
      reason: null,
      before_data: { status: 'failed', attempts: 2 },
      after_data: {
        status: 'queued',
        job_id: queuedJobId,
        deduplicated: false,
      },
      outcome: 'success',
    });

    const second = await request(app.getHttpServer())
      .post(`/api/v1/admin/jobs/${fixtures.failedJobId}/retry`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({})
      .expect(202);
    expect(second.body as RetryResponse).toMatchObject({
      job_id: queuedJobId,
      status: 'queued',
      deduplicated: true,
    });
  });

  it('trims the operator’s reason when a retry is queued', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/admin/jobs/${fixtures.failedJobId}/retry`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: '  stuck job  ' })
      .expect(202);

    const audit = await database.pool.query<AuditIntegrityRow>(
      `SELECT actor_id, reason, before_data, after_data, outcome, detail, request_id
       FROM audit_log
       WHERE action = 'job.retry' AND target_id = $1`,
      [String(fixtures.failedJobId)],
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]).toMatchObject({
      actor_id: fixtures.adminId,
      reason: 'stuck job',
      outcome: 'success',
    });
  });

  it('rejects a retry reason that is too short after trimming', async () => {
    const jobsBefore = await database.pool.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM jobs',
    );
    const auditBefore = await database.pool.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM audit_log',
    );

    const response = await request(app.getHttpServer())
      .post(`/api/v1/admin/jobs/${fixtures.failedJobId}/retry`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: ' ab ' })
      .expect(422);

    expect((response.body as ProblemResponse).error.code).toBe(
      'VALIDATION_ERROR',
    );
    const jobsAfter = await database.pool.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM jobs',
    );
    const auditAfter = await database.pool.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM audit_log',
    );
    expect(jobsAfter.rows[0].count).toBe(jobsBefore.rows[0].count);
    expect(auditAfter.rows[0].count).toBe(auditBefore.rows[0].count);
  });

  it('records explicit before/after evidence when a recompute is queued', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/admin/scores/recompute')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('x-request-id', 'recompute-zone-audit')
      .send({ zone_id: fixtures.zoneId, species: 'bilberry' })
      .expect(202);
    const jobId = (response.body as RetryResponse).job_id;

    const audit = await database.pool.query<AuditIntegrityRow>(
      `SELECT actor_id, reason, before_data, after_data, outcome, detail, request_id
       FROM audit_log
       WHERE action = 'scores.recompute' AND target_id = $1`,
      [fixtures.zoneId],
    );

    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]).toMatchObject({
      actor_id: fixtures.adminId,
      reason: null,
      before_data: { status: 'none', job_id: null },
      after_data: {
        status: 'queued',
        job_id: jobId,
        deduplicated: false,
      },
      outcome: 'success',
      request_id: 'recompute-zone-audit',
      detail: {
        zone_id: fixtures.zoneId,
        species: 'bilberry',
        job_id: jobId,
      },
    });
  });

  it('records the operator’s reason when a recompute is queued', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/admin/scores/recompute')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        zone_id: fixtures.zoneId,
        species: 'bilberry',
        reason: 'nightly refresh',
      })
      .expect(202);
    const jobId = (response.body as RetryResponse).job_id;

    const audit = await database.pool.query<AuditIntegrityRow>(
      `SELECT actor_id, reason, before_data, after_data, outcome, detail, request_id
       FROM audit_log
       WHERE action = 'scores.recompute' AND target_id = $1`,
      [fixtures.zoneId],
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]).toMatchObject({
      actor_id: fixtures.adminId,
      reason: 'nightly refresh',
      outcome: 'success',
      after_data: {
        status: 'queued',
        job_id: jobId,
        deduplicated: false,
      },
      detail: {
        zone_id: fixtures.zoneId,
        species: 'bilberry',
        job_id: jobId,
      },
    });
  });

  it('rejects a blank recompute reason before writing a job or audit', async () => {
    const jobsBefore = await database.pool.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM jobs',
    );
    const auditBefore = await database.pool.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM audit_log',
    );

    const response = await request(app.getHttpServer())
      .post('/api/v1/admin/scores/recompute')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: '   ' })
      .expect(422);

    expect((response.body as ProblemResponse).error.code).toBe(
      'VALIDATION_ERROR',
    );
    const jobsAfter = await database.pool.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM jobs',
    );
    const auditAfter = await database.pool.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM audit_log',
    );
    expect(jobsAfter.rows[0].count).toBe(jobsBefore.rows[0].count);
    expect(auditAfter.rows[0].count).toBe(auditBefore.rows[0].count);
  });

  it('refuses to retry running, queued or missing jobs', async () => {
    const server = app.getHttpServer();
    for (const jobId of [fixtures.runningJobId, fixtures.queuedJobId]) {
      const response = await request(server)
        .post(`/api/v1/admin/jobs/${jobId}/retry`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({})
        .expect(409);
      expect((response.body as ProblemResponse).error.code).toBe(
        'JOB_NOT_FINISHED',
      );
    }

    await request(server)
      .post('/api/v1/admin/jobs/999999/retry')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({})
      .expect(404);

    const audit = await database.pool.query<AuditIntegrityRow>(
      `SELECT outcome, detail FROM audit_log
       WHERE action = 'job.retry' AND target_id = $1 AND outcome = 'failure'`,
      [String(fixtures.runningJobId)],
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]).toMatchObject({
      outcome: 'failure',
      detail: { code: 'JOB_NOT_FINISHED' },
    });
  });

  it('exposes live leases, heartbeats and stuck state in the admin queue', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/admin/jobs')
      .query({ status: 'running' })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const body = response.body as JobListResponse;
    const live = body.jobs.find((job) => job.id === fixtures.runningJobId);
    const stale = body.jobs.find((job) => job.id === fixtures.staleJobId);

    expect(body.total).toBe(2);
    expect(body.stuck_count).toBe(1);
    expect(live).toMatchObject({
      status: 'running',
      worker_id: 'worker-live',
      lease_expired: false,
      stuck: false,
      recovery_count: 0,
    });
    expect(live?.heartbeat_age_seconds).toBeGreaterThanOrEqual(0);
    expect(stale).toMatchObject({
      status: 'running',
      worker_id: 'worker-stale',
      lease_expired: true,
      stuck: true,
      recovery_count: 0,
    });
    expect(stale?.heartbeat_age_seconds).toBeGreaterThanOrEqual(9 * 60);
    expect(stale?.stuck_for_seconds).toBeGreaterThanOrEqual(9 * 60);
  });

  it('claims a queued job and fences heartbeats to its live owner', async () => {
    const claimed = await database.pool.query<{
      id: string;
      status: string;
      attempts: number;
      worker_id: string;
      heartbeat_at: Date;
      lease_expires_at: Date;
    }>('SELECT * FROM claim_job($1, $2)', ['worker-test', 120]);

    expect(claimed.rows).toHaveLength(1);
    expect(claimed.rows[0]).toMatchObject({
      id: String(fixtures.queuedJobId),
      status: 'running',
      attempts: 1,
      worker_id: 'worker-test',
    });
    expect(claimed.rows[0].heartbeat_at).toBeInstanceOf(Date);
    expect(claimed.rows[0].lease_expires_at.getTime()).toBeGreaterThan(
      Date.now(),
    );

    const heartbeat = await database.pool.query<{ ok: boolean }>(
      'SELECT heartbeat_job($1, $2, $3) AS ok',
      [fixtures.queuedJobId, 'worker-test', 120],
    );
    const foreign = await database.pool.query<{ ok: boolean }>(
      'SELECT heartbeat_job($1, $2, $3) AS ok',
      [fixtures.queuedJobId, 'worker-other', 120],
    );
    expect(heartbeat.rows[0].ok).toBe(true);
    expect(foreign.rows[0].ok).toBe(false);

    await database.pool.query(
      `UPDATE jobs SET lease_expires_at = now() - interval '1 second'
       WHERE id = $1`,
      [fixtures.queuedJobId],
    );
    const expired = await database.pool.query<{ ok: boolean }>(
      'SELECT heartbeat_job($1, $2, $3) AS ok',
      [fixtures.queuedJobId, 'worker-test', 120],
    );
    expect(expired.rows[0].ok).toBe(false);
  });

  it('fences completion to the current worker and a live lease', async () => {
    await database.pool.query('SELECT * FROM claim_job($1, $2)', [
      'worker-complete',
      120,
    ]);

    const foreign = await database.pool.query<{ ok: boolean }>(
      'SELECT complete_job($1, $2) AS ok',
      [fixtures.queuedJobId, 'worker-other'],
    );
    const completed = await database.pool.query<{ ok: boolean }>(
      'SELECT complete_job($1, $2) AS ok',
      [fixtures.queuedJobId, 'worker-complete'],
    );
    expect(foreign.rows[0].ok).toBe(false);
    expect(completed.rows[0].ok).toBe(true);

    const job = await database.pool.query<{
      status: string;
      heartbeat_at: Date | null;
      lease_expires_at: Date | null;
      worker_id: string | null;
    }>(
      `SELECT status, heartbeat_at, lease_expires_at, worker_id
       FROM jobs WHERE id = $1`,
      [fixtures.queuedJobId],
    );
    expect(job.rows[0]).toMatchObject({
      status: 'done',
      heartbeat_at: null,
      lease_expires_at: null,
      worker_id: 'worker-complete',
    });
  });

  it('records a fenced worker failure with its error', async () => {
    await database.pool.query('SELECT * FROM claim_job($1, $2)', [
      'worker-fail',
      120,
    ]);

    const foreign = await database.pool.query<{ ok: boolean }>(
      `SELECT fail_job($1, $2, $3) AS ok`,
      [fixtures.queuedJobId, 'worker-other', 'not mine'],
    );
    const failed = await database.pool.query<{ ok: boolean }>(
      `SELECT fail_job($1, $2, $3) AS ok`,
      [fixtures.queuedJobId, 'worker-fail', 'scorer exploded'],
    );
    expect(foreign.rows[0].ok).toBe(false);
    expect(failed.rows[0].ok).toBe(true);

    const job = await database.pool.query<{
      status: string;
      worker_id: string | null;
      lease_expires_at: Date | null;
      last_error: string | null;
    }>(
      `SELECT status, worker_id, lease_expires_at, last_error
       FROM jobs WHERE id = $1`,
      [fixtures.queuedJobId],
    );
    expect(job.rows[0]).toMatchObject({
      status: 'failed',
      worker_id: 'worker-fail',
      lease_expires_at: null,
      last_error: 'scorer exploded',
    });
  });

  it('reaps an expired lease back to queued with recovery evidence', async () => {
    const reaped = await database.pool.query<{
      job_id: string;
      result: string;
    }>('SELECT * FROM reap_stale_jobs($1)', [10]);

    expect(reaped.rows).toEqual(
      expect.arrayContaining([
        { job_id: String(fixtures.staleJobId), result: 'requeued' },
      ]),
    );
    const job = await database.pool.query<{
      status: string;
      attempts: number;
      worker_id: string | null;
      heartbeat_at: Date | null;
      lease_expires_at: Date | null;
      recovered_at: Date | null;
      recovery_count: number;
      finished_at: Date | null;
      last_error: string | null;
    }>(
      `SELECT status, attempts, worker_id, heartbeat_at, lease_expires_at,
              recovered_at, recovery_count, finished_at, last_error
       FROM jobs WHERE id = $1`,
      [fixtures.staleJobId],
    );
    expect(job.rows[0]).toMatchObject({
      status: 'queued',
      attempts: 1,
      worker_id: null,
      heartbeat_at: null,
      lease_expires_at: null,
      recovery_count: 1,
      finished_at: null,
      last_error: 'lease expired before completion',
    });
    expect(job.rows[0].recovered_at).toBeInstanceOf(Date);
  });

  it('fails an expired job instead of colliding with a newer queued dedupe key', async () => {
    await database.pool.query(
      `INSERT INTO jobs (type, payload, dedupe_key, status, run_at)
       VALUES ('recompute_all', '{}', 'stale-source', 'queued', now())`,
    );

    const reaped = await database.pool.query<{
      job_id: string;
      result: string;
    }>('SELECT * FROM reap_stale_jobs($1)', [10]);
    expect(reaped.rows).toEqual(
      expect.arrayContaining([
        { job_id: String(fixtures.staleJobId), result: 'failed' },
      ]),
    );

    const job = await database.pool.query<{
      status: string;
      recovery_count: number;
      last_error: string | null;
    }>('SELECT status, recovery_count, last_error FROM jobs WHERE id = $1', [
      fixtures.staleJobId,
    ]);
    expect(job.rows[0]).toMatchObject({
      status: 'failed',
      recovery_count: 1,
      last_error:
        'lease expired; a newer queued job with the same dedupe key exists',
    });
  });

  it('rejects direct updates and deletes against audit rows', async () => {
    const inserted = await database.pool.query<{ id: string }>(
      `INSERT INTO audit_log (action, target_type)
       VALUES ('test.append_only', 'test') RETURNING id`,
    );
    const id = inserted.rows[0].id;

    await expect(
      database.pool.query('UPDATE audit_log SET reason = $1 WHERE id = $2', [
        'tampered',
        id,
      ]),
    ).rejects.toThrow(/append-only/i);
    await expect(
      database.pool.query('DELETE FROM audit_log WHERE id = $1', [id]),
    ).rejects.toThrow(/append-only/i);

    const row = await database.pool.query<{ reason: string | null }>(
      'SELECT reason FROM audit_log WHERE id = $1',
      [id],
    );
    expect(row.rows).toHaveLength(1);
    expect(row.rows[0].reason).toBeNull();
  });

  it('lists recent operations alert deliveries and filters the audit log to them', async () => {
    await database.pool.query(
      `INSERT INTO audit_log
         (actor_id, action, target_type, target_id, detail, request_id, outcome, created_at)
       VALUES
         (NULL, 'ops.alert', 'operations', 'coverage',
          $1::jsonb, 'alert-run-1', 'success', now() - interval '3 minutes'),
         (NULL, 'ops.alert', 'operations', 'queue-age',
          $2::jsonb, 'alert-run-2', 'failure', now() - interval '2 minutes'),
         (NULL, 'ops.alert.recovery', 'operations', 'coverage',
          $3::jsonb, 'alert-run-3', 'success', now() - interval '1 minute'),
         ($4, 'user.role', 'user', $5,
          '{}'::jsonb, 'role-run', 'success', now())`,
      [
        JSON.stringify({
          kind: 'alert',
          label: 'Score coverage',
          status: 'warn',
          previous_status: 'ok',
          delivery: 'delivered',
          response_status: 204,
          error: null,
        }),
        JSON.stringify({
          kind: 'alert',
          label: 'Queue age',
          status: 'fail',
          previous_status: 'warn',
          delivery: 'failed',
          response_status: 503,
          error: 'upstream unavailable',
          webhook_url: 'https://hooks.example.test/secret',
        }),
        JSON.stringify({
          kind: 'recovery',
          label: 'Score coverage',
          status: 'ok',
          previous_status: 'fail',
          delivery: 'delivered',
          response_status: 204,
          error: null,
        }),
        fixtures.adminId,
        fixtures.targetId,
      ],
    );

    const alerts = await request(app.getHttpServer())
      .get('/api/v1/admin/operations/alerts')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const body = alerts.body as {
      alerts: Array<{
        id: number;
        transition: string;
        check_id: string;
        label: string | null;
        status: string;
        previous_status: string | null;
        delivery: string;
        response_status: number | null;
        error: string | null;
        created_at: string;
      }>;
    };
    expect(body.alerts).toHaveLength(3);
    expect(body.alerts[0]).toMatchObject({
      transition: 'recovery',
      check_id: 'coverage',
      status: 'ok',
      previous_status: 'fail',
      delivery: 'delivered',
    });
    expect(body.alerts[1]).toMatchObject({
      transition: 'escalation',
      check_id: 'queue-age',
      label: 'Queue age',
      status: 'fail',
      previous_status: 'warn',
      delivery: 'failed',
      response_status: 503,
      error: 'upstream unavailable',
    });
    expect(body.alerts[2]).toMatchObject({
      transition: 'initial',
      check_id: 'coverage',
      status: 'warn',
      previous_status: 'ok',
    });
    expect(JSON.stringify(body)).not.toContain('hooks.example.test');

    const filtered = await request(app.getHttpServer())
      .get('/api/v1/admin/audit')
      .query({ target_type: 'operations', page_size: 50 })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const audit = filtered.body as {
      total: number;
      entries: Array<{ action: string; target_type: string }>;
    };
    expect(audit.total).toBe(3);
    expect(audit.entries.map((entry) => entry.action).sort()).toEqual([
      'ops.alert',
      'ops.alert',
      'ops.alert.recovery',
    ]);
    expect(
      audit.entries.every((entry) => entry.target_type === 'operations'),
    ).toBe(true);
  });

  it('surfaces failed and overdue work through the admin API', async () => {
    const server = app.getHttpServer();
    const failed = await request(server)
      .get('/api/v1/admin/jobs')
      .query({ status: 'failed' })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const failedBody = failed.body as JobListResponse;
    expect(failedBody.total).toBe(1);
    expect(failedBody.jobs[0]).toMatchObject({
      id: fixtures.failedJobId,
      status: 'failed',
      attempts: 2,
      last_error: 'worker exploded',
    });

    const health = await request(server)
      .get('/api/v1/admin/operations/health')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const healthBody = health.body as OperationsHealthResponse;
    const queueAge = healthBody.checks.find(
      (check) => check.id === 'queue-age',
    );
    expect(queueAge).toMatchObject({
      status: 'warn',
      value: '1 overdue',
    });
    expect(queueAge?.detail).toContain('1 queued');

    const queueLeases = healthBody.checks.find(
      (check) => check.id === 'queue-leases',
    );
    expect(queueLeases).toMatchObject({ status: 'fail', value: '1 expired' });
    expect(queueLeases?.detail).toContain('1 running job');
  });
});
