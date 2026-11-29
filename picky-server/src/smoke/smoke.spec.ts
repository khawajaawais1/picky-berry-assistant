import { createServer, IncomingMessage, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { runSmoke } from './smoke';

type Handler = (req: IncomingMessage) => { status: number; body?: unknown };

describe('runSmoke against a fake API', () => {
  let server: Server;
  let handlers: Record<'health' | 'login' | 'zones' | 'analytics', Handler>;
  let baseUrl: string;

  // A fixed route table: no handler is chosen by indexing with the request.
  function respond(req: IncomingMessage, path: string) {
    switch (`${req.method} ${path}`) {
      case 'GET /health':
        return handlers.health(req);
      case 'POST /auth/login':
        return handlers.login(req);
      case 'GET /zones':
        return handlers.zones(req);
      case 'GET /me/analytics':
        return handlers.analytics(req);
      default:
        return { status: 404, body: {} };
    }
  }

  beforeEach(async () => {
    handlers = {
      health: () => ({ status: 200, body: { status: 'ok' } }),
      login: () => ({ status: 200, body: { access_token: 'token-1' } }),
      zones: (req) => ({
        status: req.headers.authorization === 'Bearer token-1' ? 200 : 401,
        body: { type: 'FeatureCollection', features: [] },
      }),
      analytics: (req) => ({
        status: req.headers.authorization === 'Bearer token-1' ? 200 : 401,
        body: {},
      }),
    };
    server = createServer((req, res) => {
      const path = (req.url ?? '').split('?')[0].replace('/api/v1', '');
      const reply = respond(req, path);
      res.writeHead(reply.status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(reply.body ?? {}));
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  });

  afterEach(
    () => new Promise<void>((resolve) => server.close(() => resolve())),
  );

  const options = () => ({
    baseUrl,
    email: 'smoke@example.com',
    password: 'a-long-test-password',
  });

  it('passes every step when the API is healthy', async () => {
    const result = await runSmoke(options());

    expect(result.ok).toBe(true);
    expect(result.steps.map((step) => [step.name, step.status])).toEqual([
      ['health', 'pass'],
      ['login', 'pass'],
      ['zones', 'pass'],
      ['my analytics', 'pass'],
    ]);
  });

  it('fails the run when the health check fails but still tries the rest', async () => {
    handlers.health = () => ({ status: 503 });

    const result = await runSmoke(options());

    expect(result.ok).toBe(false);
    expect(result.steps[0]).toMatchObject({ name: 'health', status: 'fail' });
    expect(result.steps[1]).toMatchObject({ name: 'login', status: 'pass' });
  });

  it('skips the authenticated steps when login fails', async () => {
    handlers.login = () => ({ status: 401 });

    const result = await runSmoke(options());

    expect(result.ok).toBe(false);
    expect(result.steps.map((step) => step.status)).toEqual([
      'pass',
      'fail',
      'skipped',
      'skipped',
    ]);
  });

  it('reports an unreachable server as a failure instead of throwing', async () => {
    const result = await runSmoke({
      ...options(),
      baseUrl: 'http://127.0.0.1:1',
    });

    expect(result.ok).toBe(false);
    expect(result.steps[0]?.status).toBe('fail');
  });
});
