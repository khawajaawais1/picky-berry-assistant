import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { config as loadEnv } from 'dotenv';
import { Pool } from 'pg';
import { seedAdminVerificationFixtures } from './admin-verification-fixtures';

/**
 * CLI wrapper for the admin staging verification fixtures. Run from picky-server:
 *
 *   npm run seed:admin-verification -- --out ../admin/verification/.local/fixtures.json
 *
 * `DATABASE_URL` may point at the local verification database or a staging database. The
 * script refuses production and never writes account passwords; seed users separately.
 */
async function main(): Promise<void> {
  loadEnv();
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Refusing to seed admin verification fixtures in production.',
    );
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is required.');
  }
  const outIndex = process.argv.indexOf('--out');
  const outPath =
    outIndex >= 0
      ? process.argv[outIndex + 1]
      : process.env.VERIFY_FIXTURES_OUT;
  if (outIndex >= 0 && !outPath) {
    throw new Error('--out needs a file path.');
  }

  // The D7 reports are regenerated on every seed because a report is judged once. Remove the
  // previous pair, which the manifest written by the last run names, so the zone stays clean.
  let previousD7ReportIds: string[] = [];
  if (outPath) {
    try {
      const prior = JSON.parse(await readFile(resolve(outPath), 'utf8')) as {
        d7?: { report_ids?: unknown };
      };
      if (Array.isArray(prior.d7?.report_ids)) {
        previousD7ReportIds = prior.d7.report_ids.filter(
          (id): id is string => typeof id === 'string',
        );
      }
    } catch {
      // No previous manifest, or it is unreadable: nothing to remove.
    }
  }

  const pool = new Pool({
    connectionString,
    max: 2,
    ssl:
      process.env.DB_SSL === 'disable' || !process.env.DB_SSL
        ? false
        : { rejectUnauthorized: false },
    options: '-c search_path=public,extensions',
  });
  try {
    const fixtures = await seedAdminVerificationFixtures(pool, {
      pickerEmail: process.env.VERIFY_PICKER_EMAIL || 'picker@example.com',
      previousD7ReportIds,
    });
    if (outPath) {
      const absolute = resolve(outPath);
      await mkdir(dirname(absolute), { recursive: true });
      await writeFile(
        absolute,
        `${JSON.stringify(fixtures, null, 2)}\n`,
        'utf8',
      );
      console.log(`Verification fixtures written to ${absolute}.`);
    }
    console.log(JSON.stringify(fixtures, null, 2));
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  void main().catch((error: unknown) => {
    console.error('Admin verification fixture seeding failed:', error);
    process.exitCode = 1;
  });
}
