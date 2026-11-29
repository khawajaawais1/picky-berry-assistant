import { ConfigService } from '@nestjs/config';
import { createPool } from './db.module';

function config(values: Record<string, unknown>): ConfigService {
  return {
    getOrThrow: (key: string) => values[key],
    get: (key: string, fallback?: unknown) => values[key] ?? fallback,
  } as unknown as ConfigService;
}

describe('createPool', () => {
  const values = { DATABASE_URL: 'postgres://u:p@localhost:5432/db' };

  it('absorbs an error on an idle client instead of crashing the instance', async () => {
    const pool = createPool(config(values));

    // Without a listener an idle-client error is an uncaught exception, which takes a serverless
    // instance down and shows up as an intermittent 500 on the next request.
    expect(pool.listenerCount('error')).toBeGreaterThan(0);
    expect(() =>
      pool.emit('error', new Error('terminated'), undefined),
    ).not.toThrow();

    await pool.end();
  });

  it('gives up on a connection that does not open, and keeps live ones alive', async () => {
    const pool = createPool(config(values));
    const options = pool.options as {
      connectionTimeoutMillis?: number;
      keepAlive?: boolean;
    };

    expect(options.connectionTimeoutMillis).toBeGreaterThan(0);
    expect(options.keepAlive).toBe(true);

    await pool.end();
  });
});
