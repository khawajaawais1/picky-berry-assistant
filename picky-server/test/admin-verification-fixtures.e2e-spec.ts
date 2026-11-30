import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import {
  resetAdminFixtures,
  startAdminIntegrationDatabase,
  type AdminIntegrationDatabase,
} from './helpers/admin-integration-db';
import { seedAdminVerificationFixtures } from '../scripts/admin-verification-fixtures';

jest.setTimeout(120_000);

describe('admin verification fixtures', () => {
  let database: AdminIntegrationDatabase;

  beforeAll(async () => {
    database = await startAdminIntegrationDatabase();
  });

  afterAll(async () => {
    if (database) {
      await database.pool.end();
      await database.container.stop();
    }
  });

  beforeEach(async () => {
    await resetAdminFixtures(database.pool);
  });

  async function seed(pool: Pool = database.pool) {
    return seedAdminVerificationFixtures(pool, {
      pickerEmail: 'picker@example.com',
    });
  }

  it('seeds visible, hidden and duplicate reports on one verification zone', async () => {
    const manifest = await seed();
    const reports = await database.pool.query<{
      id: string;
      flags: string[];
      user_id: string;
      species: string;
      submission_id: string;
    }>(
      `SELECT id, flags, user_id, species, submission_id
       FROM reports WHERE zone_id = $1 ORDER BY id`,
      [manifest.zone.id],
    );

    expect(manifest.reports.visible_id).toBeTruthy();
    expect(manifest.reports.hidden_id).toBeTruthy();
    expect(manifest.reports.duplicate_ids).toHaveLength(2);
    // Five fixed rows plus the four fresh D7 trust/verdict reports.
    expect(reports.rows).toHaveLength(9);
    const d7 = reports.rows.filter((row) =>
      manifest.d7.report_ids.includes(row.id),
    );
    expect(d7).toHaveLength(4);
    // The loader marks its own D7 rows so cleanup never depends on a manifest.
    expect(d7.every((row) => row.submission_id === row.id)).toBe(true);

    const visible = reports.rows.find(
      (row) => row.id === manifest.reports.visible_id,
    );
    const hidden = reports.rows.find(
      (row) => row.id === manifest.reports.hidden_id,
    );
    expect(visible?.flags).toEqual([]);
    expect(hidden?.flags).toEqual(['admin_hidden']);
    expect(
      reports.rows.filter((row) => row.user_id === manifest.users.deleted_id),
    ).toHaveLength(1);

    const duplicateGroups = await database.pool.query<{
      groups: number;
      extra: number;
    }>(
      `SELECT count(*)::int AS groups, COALESCE(sum(n - 1), 0)::int AS extra
       FROM (
         SELECT user_id, zone_id, species,
                (created_at AT TIME ZONE 'UTC')::date AS day,
                count(*)::int AS n
         FROM reports
         WHERE zone_id = $1 AND species = 'crowberry'
         GROUP BY user_id, zone_id, species, day
         HAVING count(*) > 1
       ) groups`,
      [manifest.zone.id],
    );
    expect(duplicateGroups.rows[0]).toEqual({ groups: 1, extra: 1 });
  });

  it('seeds a stale score alongside a fresh score', async () => {
    const manifest = await seed();
    const scores = await database.pool.query<{
      species: string;
      age_hours: number;
      model_version: string | null;
    }>(
      `SELECT species,
              extract(epoch FROM (now() - computed_at)) / 3600 AS age_hours,
              explanation->>'model_version' AS model_version
       FROM zone_scores_current WHERE zone_id = $1 ORDER BY species`,
      [manifest.zone.id],
    );

    expect(scores.rows).toHaveLength(3);
    const lingonberry = scores.rows.find(
      (row) => row.species === 'lingonberry',
    );
    const bilberry = scores.rows.find((row) => row.species === 'bilberry');
    expect(Number(lingonberry?.age_hours)).toBeGreaterThan(48);
    expect(Number(bilberry?.age_hours)).toBeLessThan(1);
    expect(
      scores.rows.every((row) => row.model_version === 'verification-seed'),
    ).toBe(true);
  });

  it('seeds a failed job, an expired lease and an overdue queued job', async () => {
    const manifest = await seed();
    const failed = await database.pool.query<{
      status: string;
      attempts: number;
      last_error: string;
      dedupe_key: string;
    }>(
      'SELECT status, attempts, last_error, dedupe_key FROM jobs WHERE id = $1',
      [manifest.jobs.failed_id],
    );
    expect(failed.rows[0]).toMatchObject({
      status: 'failed',
      attempts: 2,
      last_error: 'admin verification fixture failure',
      dedupe_key: manifest.jobs.failed_dedupe_key,
    });

    const running = await database.pool.query<{
      status: string;
      worker_id: string;
      lease_expired: boolean;
      heartbeat_at: Date;
    }>(
      `SELECT status, worker_id,
              lease_expires_at <= now() AS lease_expired, heartbeat_at
       FROM jobs WHERE id = $1`,
      [manifest.jobs.expired_lease_id],
    );
    expect(running.rows[0].status).toBe('running');
    expect(running.rows[0].worker_id).toBe('verification-stale-worker');
    expect(running.rows[0].lease_expired).toBe(true);

    const queued = await database.pool.query<{
      status: string;
      overdue: boolean;
    }>(
      `SELECT status, run_at < now() - interval '15 minutes' AS overdue
       FROM jobs WHERE id = $1`,
      [manifest.jobs.overdue_id],
    );
    expect(queued.rows[0]).toEqual({ status: 'queued', overdue: true });
  });

  it('soft-deletes the deleted-account fixture and keeps it out of active account lookups', async () => {
    const manifest = await seed();
    const deleted = await database.pool.query<{
      email: string;
      deleted_at: Date | null;
    }>('SELECT email, deleted_at FROM users WHERE id = $1', [
      manifest.users.deleted_id,
    ]);

    expect(deleted.rows[0].email).toBe(manifest.users.deleted_email);
    expect(deleted.rows[0].deleted_at).not.toBeNull();
    const active = await database.pool.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM users WHERE id = $1 AND deleted_at IS NULL',
      [manifest.users.deleted_id],
    );
    expect(active.rows[0].count).toBe(0);
  });

  it('is idempotent, so a rerun does not multiply evidence', async () => {
    const first = await seed();
    const second = await seed();

    expect(second.zone.id).toBe(first.zone.id);
    expect(second.reports.visible_id).toBe(first.reports.visible_id);
    expect(second.reports.hidden_id).toBe(first.reports.hidden_id);
    const reports = await database.pool.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM reports WHERE zone_id = $1',
      [first.zone.id],
    );
    const jobs = await database.pool.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM jobs
       WHERE dedupe_key LIKE 'admin-verification:%'`,
    );
    expect(reports.rows[0].count).toBe(9);
    expect(jobs.rows[0].count).toBe(3);

    const previousD7 = await database.pool.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM reports WHERE id = ANY($1::uuid[])',
      [first.d7.report_ids],
    );
    expect(previousD7.rows[0].count).toBe(0);
  });

  it('never deletes a report the loader did not mark, even in the verification zone', async () => {
    const manifest = await seed();
    const foreignReportId = randomUUID();
    await database.pool.query(
      `INSERT INTO reports
         (id, submission_id, user_id, zone_id, species, rating, flags, created_at)
       VALUES ($1, $2, $3, $4, 'bilberry', 4, '{}', now())`,
      [
        foreignReportId,
        randomUUID(),
        manifest.users.picker_id,
        manifest.zone.id,
      ],
    );

    await seed();

    const survived = await database.pool.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM reports WHERE id = $1',
      [foreignReportId],
    );
    expect(survived.rows[0].count).toBe(1);
  });
});
