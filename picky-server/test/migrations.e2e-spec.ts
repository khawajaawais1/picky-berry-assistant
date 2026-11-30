import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Pool } from 'pg';
import { postgisTestImage } from './helpers/admin-integration-db';

const MIGRATIONS = ['0017_ops_alerts.sql', '0018_audit_query_indexes.js'];

describe('migrations 0017 and 0018 (integration)', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;
  let migrationsDir: string;

  beforeAll(async () => {
    container = await new PostgreSqlContainer(postgisTestImage())
      .withDatabase('picky_migrations')
      .withUsername('postgres')
      .withPassword('postgres')
      .start();
    pool = new Pool({ connectionString: container.getConnectionUri() });

    await pool.query(`
      CREATE TABLE audit_log (
        id bigserial PRIMARY KEY,
        actor_id uuid,
        action text NOT NULL,
        target_type text,
        target_id uuid,
        request_id text,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `);

    const source = path.resolve(__dirname, '../migrations');
    migrationsDir = await mkdtemp(path.join(tmpdir(), 'picky-migrations-'));
    for (const file of MIGRATIONS) {
      await copyFile(path.join(source, file), path.join(migrationsDir, file));
    }
  }, 120_000);

  afterAll(async () => {
    await pool?.end();
    await container?.stop();
    if (migrationsDir) {
      await rm(migrationsDir, { recursive: true, force: true });
    }
  }, 60_000);

  it('applies both migrations through the runner, including the concurrent index build', async () => {
    const cli = path.resolve(
      __dirname,
      '../node_modules/node-pg-migrate/bin/node-pg-migrate.js',
    );
    const result = spawnSync(
      process.execPath,
      [cli, 'up', '--migrations-dir', migrationsDir],
      {
        // A temporary cwd has no .env to override DATABASE_URL.
        cwd: migrationsDir,
        encoding: 'utf8',
        env: {
          ...process.env,
          NODE_ENV: 'test',
          DATABASE_URL: container.getConnectionUri(),
        },
      },
    );
    if (result.status !== 0) {
      throw new Error(
        `node-pg-migrate up failed:\n${result.stdout}\n${result.stderr}`,
      );
    }

    const ledger = await pool.query<{ name: string }>(
      'SELECT name FROM pgmigrations ORDER BY name',
    );
    expect(ledger.rows.map((row) => row.name)).toEqual([
      '0017_ops_alerts',
      '0018_audit_query_indexes',
    ]);

    const table = await pool.query<{ name: string | null }>(
      "SELECT to_regclass('public.ops_alert_state')::text AS name",
    );
    expect(table.rows[0]?.name).toBe('ops_alert_state');

    // A concurrent build inside the batch transaction would have failed above.
    const indexes = await pool.query<{ name: string; valid: boolean }>(`
        SELECT indexrelid::regclass::text AS name, indisvalid AS valid
        FROM pg_index
        WHERE indexrelid IN (
          to_regclass('public.audit_log_target_ix'),
          to_regclass('public.audit_log_action_ix'),
          to_regclass('public.audit_log_request_ix')
        )
        ORDER BY name
      `);
    expect(indexes.rows).toEqual([
      { name: 'audit_log_action_ix', valid: true },
      { name: 'audit_log_request_ix', valid: true },
      { name: 'audit_log_target_ix', valid: true },
    ]);
  }, 120_000);
});
