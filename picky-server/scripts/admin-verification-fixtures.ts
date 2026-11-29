import { randomUUID } from 'node:crypto';
import { cellToParent, latLngToCell } from 'h3-js';
import { Pool, type PoolClient } from 'pg';

/**
 * Deterministic edge cases for the staging verification kit.
 *
 * The loader is local/staging-only and idempotent: every run replaces the same five
 * reports, three scores and three jobs, and upserts the same zone and deleted account.
 * It never creates the operator or picker accounts; run `npm run seed:users` first so the
 * non-admin session check uses a real login.
 */

export const VERIFICATION_ZONE_NAME = 'Admin verification forest';
export const VERIFICATION_DELETED_EMAIL =
  'admin-verification-deleted@picky.test';
export const VERIFICATION_DELETED_USER_ID =
  'c1000000-0000-4000-8000-000000000001';

const ZONE_LAT = 62.26;
const ZONE_LNG = 25.78;
const ZONE_H3 = latLngToCell(ZONE_LAT, ZONE_LNG, 8);
const ZONE_H3_PARENT = cellToParent(ZONE_H3, 6);

export const VERIFICATION_REPORT_IDS = {
  visible: 'a1000000-0000-4000-8000-000000000001',
  hidden: 'a1000000-0000-4000-8000-000000000002',
  duplicateFirst: 'a1000000-0000-4000-8000-000000000003',
  duplicateSecond: 'a1000000-0000-4000-8000-000000000004',
  deletedAccount: 'a1000000-0000-4000-8000-000000000005',
} as const;

const SUBMISSION_IDS = {
  visible: 'b1000000-0000-4000-8000-000000000001',
  hidden: 'b1000000-0000-4000-8000-000000000002',
  duplicateFirst: 'b1000000-0000-4000-8000-000000000003',
  duplicateSecond: 'b1000000-0000-4000-8000-000000000004',
  deletedAccount: 'b1000000-0000-4000-8000-000000000005',
} as const;

export const VERIFICATION_DEDUPE_KEYS = {
  failed: 'admin-verification:failed',
  expiredLease: 'admin-verification:expired-lease',
  overdue: 'admin-verification:overdue',
} as const;

const FAILED_ERROR = 'admin verification fixture failure';

export interface AdminVerificationFixtures {
  generated_at: string;
  database: { host: string; name: string };
  zone: { id: string; h3: string; name: string };
  users: {
    picker_id: string;
    picker_email: string;
    deleted_id: string;
    deleted_email: string;
  };
  reports: {
    visible_id: string;
    hidden_id: string;
    duplicate_ids: [string, string];
    deleted_account_id: string;
    visible_count: number;
    hidden_count: number;
  };
  jobs: {
    failed_id: number;
    expired_lease_id: number;
    overdue_id: number;
    failed_dedupe_key: string;
    expired_lease_dedupe_key: string;
    overdue_dedupe_key: string;
  };
  markers: {
    failed_error: string;
    hidden_flag: 'admin_hidden';
    stale_species: 'lingonberry';
    duplicate_species: 'crowberry';
    deleted_email: string;
  };
  /**
   * Fresh reports for the D7 trust/verdict run. A report can be judged once, so these ids
   * are new on every seed; the next seed removes the previous pair. The verdict is recorded
   * in the append-only audit log, never reset.
   */
  d7: {
    confirm_report_id: string;
    reject_report_id: string;
    ui_report_id: string;
    score_report_id: string;
    report_ids: string[];
  };
}

export interface SeedAdminVerificationOptions {
  pickerEmail?: string;
  /** Report ids created by the previous D7 seed, removed before the new pair is inserted. */
  previousD7ReportIds?: string[];
}

function polygonWkt(lat: number, lng: number): string {
  const d = 0.01;
  return `POLYGON((${lng - d} ${lat - d},${lng + d} ${lat - d},${lng + d} ${lat + d},${lng - d} ${lat + d},${lng - d} ${lat - d}))`;
}

function databaseLabel(connectionString: string): {
  host: string;
  name: string;
} {
  try {
    const url = new URL(connectionString);
    return { host: url.hostname, name: url.pathname.replace(/^\//, '') };
  } catch {
    return { host: 'unknown', name: 'unknown' };
  }
}

export async function seedAdminVerificationFixtures(
  pool: Pool,
  options: SeedAdminVerificationOptions = {},
): Promise<AdminVerificationFixtures> {
  const pickerEmail = (options.pickerEmail ?? 'picker@example.com').trim();
  const previousD7ReportIds = (options.previousD7ReportIds ?? []).filter(
    (id) => typeof id === 'string' && id.length > 0,
  );
  const d7ConfirmReportId = randomUUID();
  const d7RejectReportId = randomUUID();
  const d7UiReportId = randomUUID();
  const d7ScoreReportId = randomUUID();
  const client: PoolClient = await pool.connect();
  try {
    await client.query('BEGIN');

    const picker = await client.query<{
      id: string;
      email: string;
      role: string;
    }>(
      `SELECT id, email, role FROM users
       WHERE lower(email) = lower($1) AND deleted_at IS NULL`,
      [pickerEmail],
    );
    const pickerRow = picker.rows[0];
    if (!pickerRow) {
      throw new Error(
        `The verification picker ${pickerEmail} does not exist. Run npm run seed:users first.`,
      );
    }
    if (pickerRow.role === 'admin') {
      throw new Error(
        `The verification picker ${pickerEmail} is an admin; the non-admin session check needs a picker.`,
      );
    }

    const zone = await client.query<{ id: string }>(
      `INSERT INTO zones
         (h3, h3_parent6, name, forest_type, forest_fraction, mire_fraction,
          habitat, fertility_class, area_km2, centroid, geom, source_version)
       VALUES
         ($1, $2, $3, 'mixed', 0.8, 0.2,
          '{"source":"admin-verification"}'::jsonb, 2, 1.1,
          ST_SetSRID(ST_MakePoint($4, $5), 4326),
          ST_GeomFromText($6, 4326),
          'admin-verification')
       ON CONFLICT (h3) DO UPDATE
       SET name = EXCLUDED.name,
           forest_type = EXCLUDED.forest_type,
           centroid = EXCLUDED.centroid,
           geom = EXCLUDED.geom,
           source_version = EXCLUDED.source_version
       RETURNING id`,
      [
        ZONE_H3,
        ZONE_H3_PARENT,
        VERIFICATION_ZONE_NAME,
        ZONE_LNG,
        ZONE_LAT,
        polygonWkt(ZONE_LAT, ZONE_LNG),
      ],
    );
    const zoneId = zone.rows[0].id;

    await client.query(
      `INSERT INTO species
         (code, latin, name_fi, name_en, colour, season_start_doy, season_end_doy)
       VALUES
         ('bilberry', 'Vaccinium myrtillus', 'Mustikka', 'Bilberry', '#5b4a9e', 190, 260),
         ('lingonberry', 'Vaccinium vitis-idaea', 'Puolukka', 'Lingonberry', '#c0392b', 200, 280),
         ('crowberry', 'Empetrum nigrum', 'Variksenmarja', 'Crowberry', '#2f6f5e', 180, 250)
       ON CONFLICT (code) DO UPDATE
       SET name_en = EXCLUDED.name_en, colour = EXCLUDED.colour`,
    );

    for (const [species, suitability] of [
      ['bilberry', 0.9],
      ['lingonberry', 0.65],
      ['crowberry', 0.4],
    ] as const) {
      await client.query(
        `INSERT INTO zone_species (zone_id, species, suitability, rules_version)
         VALUES ($1, $2, $3, 'admin-verification')
         ON CONFLICT (zone_id, species) DO UPDATE
         SET suitability = EXCLUDED.suitability,
             rules_version = EXCLUDED.rules_version`,
        [zoneId, species, suitability],
      );
    }

    // The D7 score check needs a model baseline for the recompute handler. Without one the
    // worker logs "baseline missing" and writes nothing, so seed a deterministic map score.
    const baselineExplanation = JSON.stringify({
      model_version: 'admin-verification',
      rules_version: 'admin-verification',
      reasons: ['verification_fixture'],
      inputs: {
        site_class: 'good',
        site_potential: 0.6,
        forest_share: 0.8,
        reports_used: 0,
        evidence_weight: 0,
      },
    });
    await client.query(
      `INSERT INTO zone_model_scores
         (zone_id, species, score, confidence, ripeness, explanation,
          score_date, model_version, rules_version)
       VALUES
         ($1, 'bilberry', 55, 'medium', 'ripe', $2::jsonb,
          CURRENT_DATE, 'admin-verification', 'admin-verification'),
         ($1, 'lingonberry', 50, 'medium', 'ripening', $2::jsonb,
          CURRENT_DATE, 'admin-verification', 'admin-verification'),
         ($1, 'crowberry', 40, 'low', 'unripe', $2::jsonb,
          CURRENT_DATE, 'admin-verification', 'admin-verification')
       ON CONFLICT (species, zone_id) DO UPDATE
       SET score = EXCLUDED.score,
           confidence = EXCLUDED.confidence,
           ripeness = EXCLUDED.ripeness,
           explanation = EXCLUDED.explanation,
           score_date = EXCLUDED.score_date,
           model_version = EXCLUDED.model_version,
           rules_version = EXCLUDED.rules_version,
           computed_at = now()`,
      [zoneId, baselineExplanation],
    );

    await client.query('DELETE FROM zone_scores WHERE zone_id = $1', [zoneId]);
    await client.query('DELETE FROM zone_scores_current WHERE zone_id = $1', [
      zoneId,
    ]);

    const scores = [
      {
        species: 'bilberry',
        score: 72,
        confidence: 'high',
        ripeness: 'ripe',
        computedAt: 'now()',
      },
      {
        species: 'lingonberry',
        score: 55,
        confidence: 'medium',
        ripeness: 'ripening',
        computedAt: "now() - interval '3 days'",
      },
      {
        species: 'crowberry',
        score: 30,
        confidence: 'low',
        ripeness: 'unripe',
        computedAt: "now() - interval '2 hours'",
      },
    ] as const;

    for (const score of scores) {
      const explanation = JSON.stringify({
        version: 1,
        model_version: 'verification-seed',
        reasons: ['verification-fixture'],
      });
      await client.query(
        `INSERT INTO zone_scores_current
           (zone_id, species, score, confidence, ripeness, s_model, n_eff,
            band_width, explanation, computed_at)
         VALUES ($1, $2, $3, $4, $5, $3, 0, 50, $6::jsonb, ${score.computedAt})`,
        [
          zoneId,
          score.species,
          score.score,
          score.confidence,
          score.ripeness,
          explanation,
        ],
      );
      await client.query(
        `INSERT INTO zone_scores
           (zone_id, species, computed_at, score, confidence, ripeness,
            s_model, n_eff, band_width, explanation)
         VALUES ($1, $2, ${score.computedAt}, $3, $4, $5, $3, 0, 50, $6::jsonb)`,
        [
          zoneId,
          score.species,
          score.score,
          score.confidence,
          score.ripeness,
          explanation,
        ],
      );
    }

    await client.query(
      `INSERT INTO users
         (id, email, password_hash, nickname, role, lang, privacy_level,
          email_verified_at, deleted_at)
       VALUES
         ($1, $2, 'verification-no-login', 'Deleted verification account',
          'picker', 'en', 'private', now() - interval '30 days',
          now() - interval '1 day')
       ON CONFLICT (id) DO UPDATE
       SET email = EXCLUDED.email,
           deleted_at = EXCLUDED.deleted_at,
           email_verified_at = EXCLUDED.email_verified_at`,
      [VERIFICATION_DELETED_USER_ID, VERIFICATION_DELETED_EMAIL],
    );

    const reportIds = Object.values(VERIFICATION_REPORT_IDS);
    await client.query('DELETE FROM reports WHERE id = ANY($1::uuid[])', [
      reportIds,
    ]);

    await client.query(
      `INSERT INTO reports
         (id, submission_id, user_id, zone_id, species, rating, flags, created_at)
       VALUES
         ($1, $2, $3, $4, 'bilberry', 5, '{}',
          date_trunc('day', now() - interval '1 day') + interval '12 hours'),
         ($5, $6, $3, $4, 'lingonberry', 1, ARRAY['admin_hidden'],
          date_trunc('day', now() - interval '1 day') + interval '13 hours'),
         ($7, $8, $3, $4, 'crowberry', 3, '{}',
          date_trunc('day', now() - interval '1 day') + interval '10 hours'),
         ($9, $10, $3, $4, 'crowberry', 4, '{}',
          date_trunc('day', now() - interval '1 day') + interval '11 hours'),
         ($11, $12, $13, $4, 'bilberry', 2, '{}',
          date_trunc('day', now() - interval '1 day') + interval '14 hours')`,
      [
        VERIFICATION_REPORT_IDS.visible,
        SUBMISSION_IDS.visible,
        pickerRow.id,
        zoneId,
        VERIFICATION_REPORT_IDS.hidden,
        SUBMISSION_IDS.hidden,
        VERIFICATION_REPORT_IDS.duplicateFirst,
        SUBMISSION_IDS.duplicateFirst,
        VERIFICATION_REPORT_IDS.duplicateSecond,
        SUBMISSION_IDS.duplicateSecond,
        VERIFICATION_REPORT_IDS.deletedAccount,
        SUBMISSION_IDS.deletedAccount,
        VERIFICATION_DELETED_USER_ID,
      ],
    );

    if (previousD7ReportIds.length > 0) {
      await client.query('DELETE FROM reports WHERE id = ANY($1::uuid[])', [
        previousD7ReportIds,
      ]);
    }
    await client.query(
      `INSERT INTO reports
         (id, submission_id, user_id, zone_id, species, rating, flags, created_at)
       VALUES
         ($1, $2, $3, $4, 'bilberry', 4, '{}', now()),
         ($5, $6, $3, $4, 'bilberry', 2, '{}', now()),
         ($7, $8, $3, $4, 'bilberry', 3, '{}', now()),
         ($9, $10, $3, $4, 'crowberry', 5, '{}', now())`,
      [
        d7ConfirmReportId,
        randomUUID(),
        pickerRow.id,
        zoneId,
        d7RejectReportId,
        randomUUID(),
        d7UiReportId,
        randomUUID(),
        d7ScoreReportId,
        randomUUID(),
      ],
    );

    await client.query(
      `DELETE FROM jobs WHERE dedupe_key LIKE 'admin-verification:%'`,
    );

    const failed = await client.query<{ id: string }>(
      `INSERT INTO jobs
         (type, payload, dedupe_key, status, attempts, run_at, finished_at, last_error)
       VALUES
         ('recompute_all', '{"source":"admin-verification"}'::jsonb, $1,
          'failed', 2, now() - interval '2 hours', now() - interval '1 hour', $2)
       RETURNING id`,
      [VERIFICATION_DEDUPE_KEYS.failed, FAILED_ERROR],
    );
    const expired = await client.query<{ id: string }>(
      `INSERT INTO jobs
         (type, payload, dedupe_key, status, attempts, run_at, locked_at,
          worker_id, heartbeat_at, lease_expires_at)
       VALUES
         ('recompute_all', '{"source":"admin-verification"}'::jsonb, $1,
          'running', 1, now() - interval '10 minutes', now() - interval '10 minutes',
          'verification-stale-worker', now() - interval '10 minutes',
          now() - interval '5 minutes')
       RETURNING id`,
      [VERIFICATION_DEDUPE_KEYS.expiredLease],
    );
    const overdue = await client.query<{ id: string }>(
      `INSERT INTO jobs
         (type, payload, dedupe_key, status, attempts, run_at)
       VALUES
         ('recompute_all', '{"source":"admin-verification"}'::jsonb, $1,
          'queued', 0, now() - interval '30 minutes')
       RETURNING id`,
      [VERIFICATION_DEDUPE_KEYS.overdue],
    );

    const counts = await client.query<{
      visible_count: number;
      hidden_count: number;
    }>(
      `SELECT count(*) FILTER (WHERE cardinality(flags) = 0)::int AS visible_count,
              count(*) FILTER (WHERE cardinality(flags) > 0)::int AS hidden_count
       FROM reports WHERE zone_id = $1`,
      [zoneId],
    );

    await client.query('COMMIT');

    const connectionString = String(pool.options.connectionString ?? '');
    return {
      generated_at: new Date().toISOString(),
      database: databaseLabel(connectionString),
      zone: { id: zoneId, h3: ZONE_H3, name: VERIFICATION_ZONE_NAME },
      users: {
        picker_id: pickerRow.id,
        picker_email: pickerRow.email,
        deleted_id: VERIFICATION_DELETED_USER_ID,
        deleted_email: VERIFICATION_DELETED_EMAIL,
      },
      reports: {
        visible_id: VERIFICATION_REPORT_IDS.visible,
        hidden_id: VERIFICATION_REPORT_IDS.hidden,
        duplicate_ids: [
          VERIFICATION_REPORT_IDS.duplicateFirst,
          VERIFICATION_REPORT_IDS.duplicateSecond,
        ],
        deleted_account_id: VERIFICATION_REPORT_IDS.deletedAccount,
        visible_count: counts.rows[0].visible_count,
        hidden_count: counts.rows[0].hidden_count,
      },
      jobs: {
        failed_id: Number(failed.rows[0].id),
        expired_lease_id: Number(expired.rows[0].id),
        overdue_id: Number(overdue.rows[0].id),
        failed_dedupe_key: VERIFICATION_DEDUPE_KEYS.failed,
        expired_lease_dedupe_key: VERIFICATION_DEDUPE_KEYS.expiredLease,
        overdue_dedupe_key: VERIFICATION_DEDUPE_KEYS.overdue,
      },
      markers: {
        failed_error: FAILED_ERROR,
        hidden_flag: 'admin_hidden',
        stale_species: 'lingonberry',
        duplicate_species: 'crowberry',
        deleted_email: VERIFICATION_DELETED_EMAIL,
      },
      d7: {
        confirm_report_id: d7ConfirmReportId,
        reject_report_id: d7RejectReportId,
        ui_report_id: d7UiReportId,
        score_report_id: d7ScoreReportId,
        report_ids: [
          d7ConfirmReportId,
          d7RejectReportId,
          d7UiReportId,
          d7ScoreReportId,
        ],
      },
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
