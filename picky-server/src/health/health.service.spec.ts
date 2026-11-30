import { DbService } from '../db/db.service';
import { buildSha, HealthService } from './health.service';

type QueryResult = { rows: unknown[] } | Error;

function databaseWith(results: QueryResult[]): {
  service: HealthService;
  query: jest.Mock;
} {
  const query = jest.fn();
  for (const result of results) {
    if (result instanceof Error) query.mockRejectedValueOnce(result);
    else query.mockResolvedValueOnce(result);
  }
  return {
    service: new HealthService({ pool: { query } } as unknown as DbService),
    query,
  };
}

describe('buildSha', () => {
  it('prefers an explicit BUILD_SHA and accepts a Vercel-provided commit', () => {
    expect(
      buildSha({
        BUILD_SHA: 'b'.repeat(40),
        VERCEL_GIT_COMMIT_SHA: 'a'.repeat(40),
      } as NodeJS.ProcessEnv),
    ).toBe('b'.repeat(40));
    expect(
      buildSha({ VERCEL_GIT_COMMIT_SHA: 'a'.repeat(40) } as NodeJS.ProcessEnv),
    ).toBe('a'.repeat(40));
  });

  it('reports null rather than an invalid value', () => {
    expect(buildSha({} as NodeJS.ProcessEnv)).toBeNull();
    expect(
      buildSha({ BUILD_SHA: 'not-a-sha' } as NodeJS.ProcessEnv),
    ).toBeNull();
  });
});

describe('HealthService', () => {
  it('reports the build and the applied migration ledger', async () => {
    const { service, query } = databaseWith([
      { rows: [{}] },
      { rows: [{ installed: true }] },
      {
        rows: [
          { name: '0017_ops_alerts' },
          { name: '0018_audit_query_indexes' },
        ],
      },
    ]);

    const health = await service.check();

    expect(health.status).toBe('ok');
    expect(health.db).toBe('ok');
    expect(health.version).toEqual(expect.any(String));
    expect(health).toHaveProperty('build_sha');
    expect(health.migrations).toEqual({
      installed: true,
      applied: 2,
      latest: '0018_audit_query_indexes',
    });
    expect(query).toHaveBeenCalledTimes(3);
  });

  it('reports the newest applied migration even when the ledger ran out of order', async () => {
    const { service } = databaseWith([
      { rows: [{}] },
      { rows: [{ installed: true }] },
      {
        rows: [
          { name: '0018_audit_query_indexes' },
          { name: '0017_ops_alerts' },
        ],
      },
    ]);

    await expect(service.check()).resolves.toMatchObject({
      migrations: {
        installed: true,
        applied: 2,
        latest: '0018_audit_query_indexes',
      },
    });
  });

  it('reports an uninstalled ledger before the first migration', async () => {
    const { service } = databaseWith([
      { rows: [{}] },
      { rows: [{ installed: false }] },
    ]);

    await expect(service.check()).resolves.toMatchObject({
      migrations: { installed: false, applied: 0, latest: null },
    });
  });

  it('does not fail health when the ledger query errors', async () => {
    const { service } = databaseWith([
      { rows: [{}] },
      new Error('permission denied for table pgmigrations'),
    ]);

    await expect(service.check()).resolves.toMatchObject({
      status: 'ok',
      db: 'ok',
      migrations: { installed: false, applied: 0, latest: null },
    });
  });
});
