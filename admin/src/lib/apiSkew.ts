import type { HealthResponse } from '../api/types';
import { CONSOLE_ENVIRONMENT, type AppEnvironment } from './environment';

const SHA_PATTERN = /^[0-9a-f]{7,40}$/i;

function normalizeSha(value: string | null | undefined): string | null {
  const trimmed = value?.trim().toLowerCase();
  return trimmed && SHA_PATTERN.test(trimmed) ? trimmed : null;
}

function normalizeMigration(
  value: string | null | undefined,
): string | null {
  const trimmed = value?.trim().replace(/\.(sql|js|ts)$/i, '');
  return trimmed ? trimmed : null;
}

/** The newest migration in this repository, injected by vite.config.ts. */
function expectedMigration(): string | null {
  if (typeof __ADMIN_EXPECTED_MIGRATION__ !== 'string') return null;
  return normalizeMigration(__ADMIN_EXPECTED_MIGRATION__);
}

function migrationNumber(name: string | null): number | null {
  if (!name) return null;
  const match = /^(\d{4})_/.exec(name);
  return match ? Number(match[1]) : null;
}

/**
 * A database is behind only when its newest migration is older than this
 * build's. An equal or newer migration is not skew: the API and console deploy
 * separately, and a migration may land before the console is rebuilt.
 */
export function isMigrationBehind(
  latest: string | null,
  expected: string,
): boolean {
  if (!latest) return true;
  if (latest === expected) return false;
  const latestNumber = migrationNumber(latest);
  const expectedNumber = migrationNumber(expected);
  if (latestNumber !== null && expectedNumber !== null) {
    return latestNumber < expectedNumber;
  }
  return latest < expected;
}

type SkewHealth = Pick<HealthResponse, 'build_sha' | 'migrations'>;

interface ApiSkew {
  skewed: boolean;
  messages: string[];
}

interface SkewOptions {
  environment?: AppEnvironment;
  expected?: string | null;
}

/**
 * The console and the API deploy separately, so a different build SHA is normal.
 * Only warn when the API cannot prove it is current: no build SHA, no migration
 * ledger, or a database behind the newest migration this console expects.
 */
export function describeApiSkew(
  health: SkewHealth | null | undefined,
  {
    environment = CONSOLE_ENVIRONMENT,
    expected = expectedMigration(),
  }: SkewOptions = {},
): ApiSkew {
  // Local development talks to whatever `npm run dev` started; there is no deploy to skew.
  if (environment === 'local' || !health) {
    return { skewed: false, messages: [] };
  }

  const messages: string[] = [];

  if (!normalizeSha(health.build_sha)) {
    messages.push(
      'The API does not report its build SHA, so this console cannot confirm which build is serving it.',
    );
  }

  if (!health.migrations) {
    messages.push('The API does not report applied migrations.');
  } else if (health.migrations.installed !== true) {
    messages.push(
      'The API database has no migration ledger; run npm run db:migrate.',
    );
  } else if (expected) {
    const latest = normalizeMigration(health.migrations.latest);
    if (isMigrationBehind(latest, expected)) {
      messages.push(
        latest
          ? `The API database is at ${latest}, but this build expects ${expected}.`
          : `The API database has no applied migrations; this build expects ${expected}.`,
      );
    }
  }

  return { skewed: messages.length > 0, messages };
}
