import assert from 'node:assert/strict';
import test from 'node:test';
import { publicConfig, resolveConfig } from '../lib/config.mjs';

const baseEnv = {
  VERIFY_ADMIN_URL: 'http://127.0.0.1:4173/',
  VERIFY_API_URL: 'http://127.0.0.1:3100/api/v1/',
  VERIFY_ADMIN_EMAIL: 'admin@example.com',
  VERIFY_ADMIN_PASSWORD: 'admin-password',
  VERIFY_PICKER_EMAIL: 'picker@example.com',
  VERIFY_PICKER_PASSWORD: 'picker-password',
  VERIFY_FIXTURES: '/tmp/picky-fixtures.json',
};

test('normalises the two origins and keeps evidence under the kit', () => {
  const config = resolveConfig(baseEnv, {
    cwd: '/repo/admin',
    startedAt: new Date('2026-11-29T12:34:56.000Z'),
  });
  assert.equal(config.adminUrl, 'http://127.0.0.1:4173');
  assert.equal(config.apiUrl, 'http://127.0.0.1:3100/api/v1');
  assert.equal(
    config.evidenceDir,
    '/repo/admin/verification/evidence/runs/2026-11-29T12-34-56-000Z',
  );
  assert.equal(config.fixturesPath, '/tmp/picky-fixtures.json');
  assert.equal(config.headed, false);
  assert.equal(config.credentials.admin.email, 'admin@example.com');
  assert.equal(config.credentials.picker.email, 'picker@example.com');
});

test('requires both accounts and the fixture manifest', () => {
  assert.throws(() => resolveConfig({ ...baseEnv, VERIFY_ADMIN_PASSWORD: '' }), /VERIFY_ADMIN_PASSWORD/);
  assert.throws(() => resolveConfig({ ...baseEnv, VERIFY_PICKER_EMAIL: '' }), /VERIFY_PICKER_EMAIL/);
  assert.throws(() => resolveConfig({ ...baseEnv, VERIFY_FIXTURES: '' }), /VERIFY_FIXTURES/);
  assert.throws(() => resolveConfig({ ...baseEnv, VERIFY_ADMIN_URL: '' }), /VERIFY_ADMIN_URL/);
});

test('rejects a non-http origin and honours --headed', () => {
  assert.throws(
    () => resolveConfig({ ...baseEnv, VERIFY_ADMIN_URL: 'file:///tmp/admin.html' }),
    /http/i,
  );
  const config = resolveConfig(baseEnv, { headed: true });
  assert.equal(config.headed, true);
});

test('the printable config never contains credentials', () => {
  const config = resolveConfig(baseEnv);
  const printable = JSON.stringify(publicConfig(config));
  assert.ok(!printable.includes('admin-password'));
  assert.ok(!printable.includes('picker-password'));
  assert.ok(printable.includes('admin@example.com'));
});
