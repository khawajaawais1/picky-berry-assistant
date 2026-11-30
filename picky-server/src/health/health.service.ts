import { Injectable } from '@nestjs/common';
import { DbService } from '../db/db.service';

/** npm injects the package version for `npm start`/`npm test`; direct node starts fall back. */
export const API_VERSION =
  process.env.API_VERSION?.trim() ||
  process.env.npm_package_version?.trim() ||
  '1.0.0';

const COMMIT_SHA_PATTERN = /^[0-9a-f]{7,40}$/i;

/**
 * The commit this API was built from. Vercel and CI export a SHA at build time;
 * a plain local `npm start` has no provenance, so the field is null rather than
 * the console comparing against an invented value.
 */
export function buildSha(env: NodeJS.ProcessEnv = process.env): string | null {
  for (const value of [
    env.BUILD_SHA,
    env.VERCEL_GIT_COMMIT_SHA,
    env.GIT_COMMIT_SHA,
    env.SOURCE_VERSION,
  ]) {
    const trimmed = value?.trim();
    if (trimmed && COMMIT_SHA_PATTERN.test(trimmed)) return trimmed;
  }
  return null;
}

export const BUILD_SHA = buildSha();

/** What node-pg-migrate's ledger says the database has applied. */
export interface MigrationState {
  /** False before the first `db:migrate`, or when the ledger cannot be read. */
  installed: boolean;
  applied: number;
  latest: string | null;
}

export interface HealthResponse {
  status: 'ok';
  db: 'ok';
  version: string;
  build_sha: string | null;
  migrations: MigrationState;
}

@Injectable()
export class HealthService {
  constructor(private readonly database: DbService) {}

  async check(): Promise<HealthResponse> {
    await this.database.pool.query('SELECT 1');
    return {
      status: 'ok',
      db: 'ok',
      version: API_VERSION,
      build_sha: BUILD_SHA,
      migrations: await this.migrationState(),
    };
  }

  /**
   * The ledger `node-pg-migrate up` writes. A missing table means migrations
   * have never run against this database, which the console reports as skew.
   */
  private async migrationState(): Promise<MigrationState> {
    try {
      const ledger = await this.database.pool.query<{ installed: boolean }>(
        `SELECT to_regclass('public.pgmigrations') IS NOT NULL AS installed`,
      );
      if (!ledger.rows[0]?.installed) {
        return { installed: false, applied: 0, latest: null };
      }
      const rows = await this.database.pool.query<{ name: string }>(
        `SELECT name FROM pgmigrations`,
      );
      const names = rows.rows.map((row) => row.name);
      // The ledger records when a migration ran, not its version order. A lower
      // migration can be applied later, so pick the highest name, not the last row.
      const latest = names.reduce<string | null>(
        (highest, name) =>
          highest === null || name > highest ? name : highest,
        null,
      );
      return { installed: true, applied: names.length, latest };
    } catch {
      // Health stays a liveness answer even when the ledger is unreadable.
      return { installed: false, applied: 0, latest: null };
    }
  }
}
