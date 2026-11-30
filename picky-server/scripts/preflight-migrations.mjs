#!/usr/bin/env node
/**
 * Read-only preflight for the pending 0017/0018 rollout.
 *
 * Reports the migration ledger gap, the objects those migrations create, and
 * any INVALID index left by a failed concurrent build. Everything runs inside
 * a READ ONLY transaction, and the connection string is never printed.
 *
 * Usage, from picky-server/:
 *   PROD_DB_SESSION='postgresql://…' npm run db:preflight
 *   DB_SSL=require PROD_DB_SESSION='postgresql://…' npm run db:preflight
 *
 * Exit codes: 0 ready or already migrated, 1 stop condition, 2 usage/connection error.
 */
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import pg from 'pg';

const EXPECTED = ['0017_ops_alerts', '0018_audit_query_indexes'];
const AUDIT_INDEXES = [
  'audit_log_target_ix',
  'audit_log_action_ix',
  'audit_log_request_ix',
];
const OBJECTS = ['ops_alert_state', 'audit_log', ...AUDIT_INDEXES];
const MIGRATIONS_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'migrations',
);

function repoMigrations() {
  return readdirSync(MIGRATIONS_DIR)
    .filter((file) => /\.(sql|js)$/.test(file))
    .map((file) => file.replace(/\.(sql|js)$/, ''))
    .sort();
}

/** Never let a password or the full connection string reach the output. */
function makeRedactor(connectionString) {
  const secrets = [connectionString];
  try {
    const url = new URL(connectionString);
    if (url.password) {
      secrets.push(url.password);
      try {
        secrets.push(decodeURIComponent(url.password));
      } catch {
        // keep the encoded form only
      }
    }
  } catch {
    // not a URL; redacting the whole string is enough
  }
  return (value) =>
    secrets.reduce(
      (text, secret) => (secret ? text.split(secret).join('<redacted>') : text),
      String(value),
    );
}

function describeError(error) {
  return [error.code, error.message].filter(Boolean).join(': ');
}

export function report(
  { database, ledger, objects, invalid, repo = repoMigrations() },
  io = console,
) {
  const present = new Map(objects.map(({ name, present }) => [name, present]));
  const ledgerSet = new Set(ledger);
  const pending = repo.filter((name) => !ledgerSet.has(name));
  const unknown = ledger.filter((name) => !repo.includes(name));
  const stops = [];

  const rows = [
    ['database', database],
    ['ledger_rows', String(ledger.length)],
    ['pending_migrations', pending.length ? pending.join(', ') : '(none)'],
    ...objects.map(({ name, present }) => [name, present ?? '(null)']),
    ['invalid_indexes', invalid.length ? invalid.join(', ') : '(none)'],
  ];
  const width = Math.max(...rows.map(([label]) => label.length));
  for (const [label, value] of rows) {
    io.log(`${label.padEnd(width)} | ${value}`);
  }

  if (!present.get('audit_log')) {
    stops.push('audit_log is missing — wrong database or base schema');
  }
  if (unknown.length) {
    stops.push(
      `ledger has migrations not in this checkout: ${unknown.join(', ')}`,
    );
  }
  if (pending.length && pending.join(',') !== EXPECTED.join(',')) {
    stops.push(
      `unexpected pending set: ${pending.join(', ')} (expected none or ${EXPECTED.join(', ')})` +
        (pending.length === 1 && pending[0] === '0017_ops_alerts'
          ? ' — if that is the only gap, confirm it and use --no-check-order (section 2)'
          : ''),
    );
  }
  if (present.get('ops_alert_state') && !ledgerSet.has('0017_ops_alerts')) {
    stops.push(
      'ops_alert_state exists but 0017_ops_alerts is not in the ledger — do not run 0017; reconcile the ledger',
    );
  }
  const strayIndexes = AUDIT_INDEXES.filter(
    (name) => present.get(name) && !ledgerSet.has('0018_audit_query_indexes'),
  );
  if (strayIndexes.length) {
    stops.push(
      `${strayIndexes.join(', ')} exist but 0018_audit_query_indexes is not in the ledger`,
    );
  }
  if (invalid.length) {
    stops.push(
      `INVALID index from a failed concurrent build: ${invalid.join(', ')} — drop it concurrently before retrying`,
    );
  }
  const missingApplied = [];
  if (ledgerSet.has('0017_ops_alerts') && !present.get('ops_alert_state')) {
    missingApplied.push('ops_alert_state');
  }
  if (ledgerSet.has('0018_audit_query_indexes')) {
    for (const name of AUDIT_INDEXES) {
      if (!present.get(name)) missingApplied.push(name);
    }
  }
  if (missingApplied.length) {
    stops.push(
      `ledger says applied but objects are missing: ${missingApplied.join(', ')}`,
    );
  }

  if (stops.length) {
    io.error('\nSTOP:');
    for (const stop of stops) io.error(`- ${stop}`);
    return 1;
  }
  if (pending.length === 0) {
    io.log('\nALREADY APPLIED: 0017 and 0018 are in the ledger.');
    return 0;
  }
  io.log(
    '\nREADY: 0017_ops_alerts and 0018_audit_query_indexes are pending; nothing has been applied.',
  );
  return 0;
}

async function preflight(connectionString, redact) {
  const ssl = /^(1|true|require)$/i.test(process.env.DB_SSL ?? '')
    ? { rejectUnauthorized: false }
    : undefined;
  const client = new pg.Client({
    connectionString,
    ssl,
    application_name: 'picky-preflight',
  });

  try {
    await client.connect();
  } catch (error) {
    console.error(`cannot connect: ${redact(describeError(error))}`);
    return 2;
  }

  let started = false;
  try {
    await client.query('BEGIN TRANSACTION READ ONLY');
    started = true;
    await client.query("SET LOCAL statement_timeout = '15s'");

    const ledgerTable = (
      await client.query("SELECT to_regclass('public.pgmigrations') AS name")
    ).rows[0].name;
    if (!ledgerTable) {
      console.error('STOP: no pgmigrations table — wrong database or schema.');
      return 1;
    }

    const database = (await client.query('SELECT current_database() AS name'))
      .rows[0].name;
    const ledger = (
      await client.query('SELECT name FROM pgmigrations ORDER BY name')
    ).rows.map((row) => row.name);
    const objects = (
      await client.query(
        "SELECT n AS name, to_regclass('public.' || n) AS present FROM unnest($1::text[]) AS n",
        [OBJECTS],
      )
    ).rows;
    const invalid = (
      await client.query(`
        SELECT c.relname
          FROM pg_index i
          JOIN pg_class c ON c.oid = i.indexrelid
         WHERE NOT i.indisvalid
           AND i.indrelid = to_regclass('public.audit_log')
         ORDER BY 1
      `)
    ).rows.map((row) => row.relname);

    await client.query('ROLLBACK');
    started = false;

    return report({ database, ledger, objects, invalid });
  } catch (error) {
    console.error(`STOP: ${redact(describeError(error))}`);
    return 1;
  } finally {
    if (started) await client.query('ROLLBACK').catch(() => {});
    await client.end().catch(() => {});
  }
}

const isMain =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const connectionString = process.env.PROD_DB_SESSION?.trim();
  if (!connectionString) {
    console.error(
      'PROD_DB_SESSION is not set. Use the API production connection string (direct or session, not the :6543 pooler).',
    );
    process.exitCode = 2;
  } else {
    process.exitCode = await preflight(
      connectionString,
      makeRedactor(connectionString),
    );
  }
}
