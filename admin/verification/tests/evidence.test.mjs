import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSummary, redact } from '../lib/evidence.mjs';

const context = {
  startedAt: '2026-11-29T12:00:00.000Z',
  endedAt: '2026-11-29T12:01:00.000Z',
  config: {
    adminUrl: 'http://127.0.0.1:4173',
    apiUrl: 'http://127.0.0.1:3100/api/v1',
    commit: 'abc1234',
  },
  fixtures: { zone: { name: 'Admin verification forest' } },
  routes: [
    {
      id: 'overview',
      path: '/',
      finalPath: '/',
      description: 'Control room',
      status: 'pass',
      heading: 'Control room',
      screenshot: 'screenshots/01-overview.png',
      consoleErrors: [],
      pageErrors: [],
      failedRequests: [],
      durationMs: 120,
    },
    {
      id: 'jobs',
      path: '/jobs',
      finalPath: '/jobs',
      description: 'Queue',
      status: 'fail',
      heading: null,
      screenshot: 'screenshots/02-jobs.png',
      consoleErrors: ['boom'],
      pageErrors: [],
      failedRequests: [],
      durationMs: 80,
    },
  ],
  apiChecks: [
    { name: 'picker forbidden on /admin/overview', status: 'pass', detail: '403' },
  ],
  edgeChecks: [
    { name: 'hidden report is hidden', status: 'pass', detail: '1 hidden' },
  ],
};

test('summarises a failing run and names the failing route', () => {
  const result = buildSummary(context);
  assert.equal(result.ok, false);
  assert.deepEqual(result.counts, { pass: 3, fail: 1, skip: 0, total: 4 });
  assert.match(result.markdown, /FAIL/);
  assert.match(result.markdown, /\/jobs/);
  assert.match(result.markdown, /boom/);
  assert.match(result.markdown, /Admin verification forest/);
});

test('a run with only passes is green', () => {
  const result = buildSummary({
    ...context,
    routes: [context.routes[0]],
    apiChecks: [context.apiChecks[0]],
    edgeChecks: [],
  });
  assert.equal(result.ok, true);
  assert.match(result.markdown, /PASS/);
});

test('escapes backslashes and pipes in table cells', () => {
  const result = buildSummary({
    ...context,
    routes: [{ ...context.routes[0], heading: 'C:\\data | x' }],
    apiChecks: [],
    edgeChecks: [],
  });
  assert.ok(result.markdown.includes('C:\\\\data \\| x'));
});

test('redacts credentials before writing evidence', () => {
  const redacted = redact({
    email: 'admin@example.com',
    password: 'secret',
    access_token: 'token',
    nested: { Authorization: 'Bearer abc', refresh_token: 'refresh-credential-value' },
    headers: { cookie: 'session' },
  });
  const text = JSON.stringify(redacted);
  assert.equal(redacted.email, 'admin@example.com');
  assert.ok(!text.includes('secret'));
  assert.ok(!text.includes('Bearer abc'));
  assert.ok(!text.includes('refresh-credential-value'));
  assert.ok(!text.includes('session'));
});
