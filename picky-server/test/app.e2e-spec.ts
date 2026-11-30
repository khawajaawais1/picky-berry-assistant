import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { DB_SERVICE } from '../src/db/db.constants';
import { Pool } from 'pg';
import { JwtService } from '@nestjs/jwt';
import { configureApp } from '../src/configure-app';

function expectHealthBody(body: Record<string, unknown>) {
  expect(body).toMatchObject({
    status: 'ok',
    db: 'ok',
    version: '1.0.0',
    // The DB is mocked in this suite, so the ledger reports as uninstalled.
    migrations: { installed: false, applied: 0, latest: null },
  });
  expect(body).toHaveProperty('build_sha');
}

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL =
      'postgresql://postgres:postgres@localhost:5432/picky';
    process.env.DB_SSL = 'disable';
    process.env.JWT_SECRET = 'test-secret-with-at-least-thirty-two-characters';
    process.env.DEV_AUTH_BYPASS = 'false';
    process.env.THROTTLE_DISABLED = 'true';
    delete process.env.APP_MIN_SUPPORTED_VERSION;
    delete process.env.APP_UPDATE_URL;
    process.env.CORS_ORIGINS =
      'http://localhost:5173,http://127.0.0.1:5173,http://localhost:8081';
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DB_SERVICE)
      .useValue({
        query: jest.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] }),
        end: jest.fn().mockResolvedValue(undefined),
      } as unknown as Pool)
      .compile();

    app = moduleFixture.createNestApplication();
    // The same configuration `main.ts` applies, so the routes tested are the routes served.
    configureApp(app);
    await app.init();
  });

  it('/health (GET)', () => {
    return request(app.getHttpServer())
      .get('/health')
      .set('x-request-id', 'e2e-health-check')
      .expect(200)
      .expect((response) =>
        expectHealthBody(response.body as Record<string, unknown>),
      )
      .expect('x-request-id', 'e2e-health-check');
  });

  it('/api/v1/health (GET), where the OpenAPI document lists it', () => {
    return request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200)
      .expect((response) =>
        expectHealthBody(response.body as Record<string, unknown>),
      );
  });

  it('/api/v1/app/config (GET) serves the launch configuration publicly', () => {
    return request(app.getHttpServer())
      .get('/api/v1/app/config')
      .expect(200)
      .expect({
        min_supported_version: '0.0.0',
        update_url: null,
      });
  });

  describe('/reset-password (GET), the page an emailed link opens', () => {
    it('hands a valid token to the app and keeps it out of caches and referrers', async () => {
      const response = await request(app.getHttpServer())
        .get('/reset-password?token=abcDEF123_-token')
        .expect(200);

      expect(response.headers['content-type']).toMatch(/text\/html/);
      expect(response.headers['cache-control']).toMatch(/no-store/);
      expect(response.headers['referrer-policy']).toBe('no-referrer');
      expect(response.text).toContain(
        'picky://reset-password?token=abcDEF123_-token',
      );
    });

    it('shows no app link when the token is missing or malformed, and echoes nothing back', async () => {
      for (const query of [
        '',
        '?token=',
        '?token=<script>alert(1)</script>',
        '?token=a b',
      ]) {
        const response = await request(app.getHttpServer())
          .get(`/reset-password${query}`)
          .expect(400);
        expect(response.text).not.toContain('picky://');
        expect(response.text).not.toContain('<script>alert');
        expect(response.headers['cache-control']).toMatch(/no-store/);
      }
    });
  });

  it('allows only the configured browser origins', async () => {
    const server = app.getHttpServer();
    const allowed = await request(server)
      .get('/health')
      .set('Origin', 'http://localhost:5173')
      .expect(200);
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );

    const appOrigin = await request(server)
      .get('/health')
      .set('Origin', 'http://localhost:8081')
      .expect(200);
    expect(appOrigin.headers['access-control-allow-origin']).toBe(
      'http://localhost:8081',
    );

    const denied = await request(server)
      .get('/health')
      .set('Origin', 'https://evil.example')
      .expect(200);
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('answers preflight only for a configured origin', async () => {
    const server = app.getHttpServer();
    const allowed = await request(server)
      .options('/api/v1/visits')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST')
      .set(
        'Access-Control-Request-Headers',
        'Authorization, Content-Type, Idempotency-Key',
      )
      .expect(204);
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );
    expect(allowed.headers['access-control-allow-methods']).toContain('POST');
    expect(allowed.headers['access-control-allow-headers']).toContain(
      'Idempotency-Key',
    );

    const denied = await request(server)
      .options('/api/v1/admin/overview')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'GET');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('serves the password reset routes publicly, validating their bodies', async () => {
    const server = app.getHttpServer();

    await request(server)
      .post('/api/v1/auth/password-reset')
      .send({ email: 'not-an-email' })
      .expect(422);
    await request(server)
      .post('/api/v1/auth/password-reset/confirm')
      .send({ token: 'abc', password: 'short' })
      .expect(422);
  });

  it('protects the species, zones and visits routes without a bearer token', async () => {
    const server = app.getHttpServer();

    await request(server).get('/api/v1/species').expect(401);
    await request(server).get('/api/v1/zones').expect(401);
    await request(server).post('/api/v1/visits').send({}).expect(401);
  });

  const adminReadRoutes = [
    '/api/v1/admin/overview',
    '/api/v1/admin/operations/health',
    '/api/v1/admin/zones',
    '/api/v1/admin/jobs',
    '/api/v1/admin/reports',
    '/api/v1/admin/users',
    '/api/v1/admin/users/00000000-0000-4000-8000-000000000001',
    '/api/v1/admin/analytics',
    '/api/v1/admin/audit',
  ];

  it('protects every admin read route from anonymous requests', async () => {
    for (const route of adminReadRoutes) {
      await request(app.getHttpServer()).get(route).expect(401);
    }
  });

  it('rejects a picker on every admin route', async () => {
    const token = app.get(JwtService).sign({
      sub: '00000000-0000-4000-8000-000000000001',
      role: 'picker',
    });
    const server = app.getHttpServer();

    for (const route of adminReadRoutes) {
      await request(server)
        .get(route)
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    }
    await request(server)
      .get('/api/v1/admin/zones/00000000-0000-4000-8000-000000000002')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    await request(server)
      .post('/api/v1/admin/jobs/1/retry')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    await request(server)
      .patch('/api/v1/admin/users/00000000-0000-4000-8000-000000000001/role')
      .set('Authorization', `Bearer ${token}`)
      .send({ role: 'admin' })
      .expect(403);
    await request(server)
      .post(
        '/api/v1/admin/users/00000000-0000-4000-8000-000000000001/revoke-sessions',
      )
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'not allowed' })
      .expect(403);
    await request(server)
      .post('/api/v1/admin/scores/recompute')
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(403);
  });

  afterAll(async () => {
    await app.close();
  });
});
