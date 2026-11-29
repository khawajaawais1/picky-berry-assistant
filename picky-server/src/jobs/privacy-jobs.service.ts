import { Injectable } from '@nestjs/common';
import { DbService } from '../db/db.service';

/**
 * The retention window ADR-055 fixes for visits, reports and their evidence metadata. The test
 * beside this service fails if the constant drifts from the policy, so a change is a deliberate
 * decision rather than an accidental edit.
 */
export const PERSONAL_DATA_RETENTION_MONTHS = 12;

type PurgePayload = { user_id?: unknown };

/**
 * The `purge_personal_data` job.
 *
 * Two payloads use the same job type:
 *
 * - `{ user_id }` — account deletion has already anonymised the account's rows and queued this
 *   job to remove the remaining per-account derived record (`user_trust`). The account row stays
 *   as a tombstone because the audit log references it.
 * - `{}` — the nightly retention run. It deletes visits, reports and photo metadata older than
 *   the twelve months ADR-055 allows. Scores and counts that contain no personal data may
 *   outlive those rows.
 *
 * Deleting the reports before their visits respects `reports_visit_fk`; the whole run is one
 * transaction so a partial purge cannot leave a misleading half-state.
 */
@Injectable()
export class PrivacyJobsService {
  constructor(private readonly database: DbService) {}

  async handle(payload: PurgePayload): Promise<void> {
    const userId =
      typeof payload.user_id === 'string' && payload.user_id.length > 0
        ? payload.user_id
        : null;
    const client = await this.database.pool.connect();
    try {
      await client.query('BEGIN');
      if (userId) {
        await client.query('DELETE FROM user_trust WHERE user_id = $1', [
          userId,
        ]);
      } else {
        const months = PERSONAL_DATA_RETENTION_MONTHS;
        await client.query(
          `DELETE FROM photos
           WHERE created_at < now() - make_interval(months => $1)`,
          [months],
        );
        await client.query(
          `DELETE FROM reports
           WHERE created_at < now() - make_interval(months => $1)`,
          [months],
        );
        // A report created recently can reference an older visit. Keep the report until its own
        // window ends, but remove the visit link before the visit itself is deleted.
        await client.query(
          `UPDATE reports SET visit_id = NULL
           WHERE visit_id IN (
             SELECT id FROM visits
             WHERE created_at < now() - make_interval(months => $1)
           )`,
          [months],
        );
        await client.query(
          `DELETE FROM visits
           WHERE created_at < now() - make_interval(months => $1)`,
          [months],
        );
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
