import assert from 'node:assert/strict';
import { test } from 'node:test';

import { report } from '../preflight-migrations.mjs';

const REPO = ['0017_ops_alerts', '0018_audit_query_indexes'];
const ALL_OBJECTS = {
  ops_alert_state: 'ops_alert_state',
  audit_log: 'audit_log',
  audit_log_target_ix: 'audit_log_target_ix',
  audit_log_action_ix: 'audit_log_action_ix',
  audit_log_request_ix: 'audit_log_request_ix',
};

function objects(overrides = {}) {
  return Object.keys(ALL_OBJECTS).map((name) => ({
    name,
    present: Object.hasOwn(overrides, name) ? overrides[name] : null,
  }));
}

function run({
  database = 'picky',
  ledger = [],
  present = { audit_log: 'audit_log' },
  invalid = [],
  repo = REPO,
} = {}) {
  const out = [];
  const err = [];
  const status = report(
    { database, ledger, objects: objects(present), invalid, repo },
    {
      log: (...args) => out.push(args.join(' ')),
      error: (...args) => err.push(args.join(' ')),
    },
  );

  return { status, out: out.join('\n'), err: err.join('\n') };
}

test('reports a ready rollout without stopping', () => {
  const result = run();

  assert.equal(result.status, 0);
  assert.match(result.out, /database\s+\| picky/);
  assert.match(result.out, /ledger_rows\s+\| 0/);
  assert.match(
    result.out,
    /pending_migrations\s+\| 0017_ops_alerts, 0018_audit_query_indexes/,
  );
  assert.match(result.out, /audit_log\s+\| audit_log/);
  assert.match(result.out, /invalid_indexes\s+\| \(none\)/);
  assert.match(
    result.out,
    /READY: 0017_ops_alerts and 0018_audit_query_indexes are pending/,
  );
  assert.equal(result.err, '');
});

test('reports an already-applied rollout without stopping', () => {
  const result = run({
    ledger: REPO,
    present: ALL_OBJECTS,
  });

  assert.equal(result.status, 0);
  assert.match(result.out, /ledger_rows\s+\| 2/);
  assert.match(result.out, /pending_migrations\s+\| \(none\)/);
  assert.match(
    result.out,
    /ALREADY APPLIED: 0017 and 0018 are in the ledger\./,
  );
  assert.equal(result.err, '');
});

test('stops on a ledger gap that is not the expected pending pair', () => {
  const result = run({ ledger: ['0017_ops_alerts'] });

  assert.equal(result.status, 1);
  assert.match(
    result.err,
    /unexpected pending set: 0018_audit_query_indexes \(expected none or 0017_ops_alerts, 0018_audit_query_indexes\)/,
  );
});

test('stops when audit_log is missing', () => {
  const result = run({ present: {} });

  assert.equal(result.status, 1);
  assert.match(
    result.err,
    /audit_log is missing — wrong database or base schema/,
  );
});

test('stops when the ledger says applied but its objects are missing', () => {
  const result = run({ ledger: REPO, present: { audit_log: 'audit_log' } });

  assert.equal(result.status, 1);
  assert.match(
    result.err,
    /ledger says applied but objects are missing: ops_alert_state, audit_log_target_ix, audit_log_action_ix, audit_log_request_ix/,
  );
});

test('stops on an INVALID concurrent index build', () => {
  const result = run({
    ledger: REPO,
    present: ALL_OBJECTS,
    invalid: ['audit_log_target_ix'],
  });

  assert.equal(result.status, 1);
  assert.match(
    result.err,
    /INVALID index from a failed concurrent build: audit_log_target_ix — drop it concurrently before retrying/,
  );
});

test('stops when audit indexes exist without the 0018 ledger row', () => {
  const result = run({
    ledger: ['0017_ops_alerts'],
    present: ALL_OBJECTS,
  });

  assert.equal(result.status, 1);
  assert.match(
    result.err,
    /audit_log_target_ix, audit_log_action_ix, audit_log_request_ix exist but 0018_audit_query_indexes is not in the ledger/,
  );
  assert.match(result.err, /unexpected pending set: 0018_audit_query_indexes/);
});

test('stops when ops_alert_state exists without the 0017 ledger row', () => {
  const result = run({
    ledger: ['0018_audit_query_indexes'],
    present: ALL_OBJECTS,
  });

  assert.equal(result.status, 1);
  assert.match(
    result.err,
    /ops_alert_state exists but 0017_ops_alerts is not in the ledger — do not run 0017; reconcile the ledger/,
  );
});

test('stops when the ledger contains a migration not in this checkout', () => {
  const result = run({
    ledger: [...REPO, '0019_future'],
    present: ALL_OBJECTS,
  });

  assert.equal(result.status, 1);
  assert.match(
    result.err,
    /ledger has migrations not in this checkout: 0019_future/,
  );
});
