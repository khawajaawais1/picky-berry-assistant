import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  assertApiHealth,
  assertIgnoreCommandBuildsOnMissing,
  assertIgnoreCommandSkipsUnchanged,
  assertSignInPage,
  DEFAULT_ADMIN_DIR,
  readVercelIgnoreCommand,
  runIgnoreCommand,
  SIGN_IN_PATH,
  signInUrl,
  validateCsp,
  validateSecurityHeaders,
} from '../lib/deploy.mjs';

const adminDir = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const ignoreCommand = readVercelIgnoreCommand({ cwd: adminDir });
const oldIgnoreCommand =
  'git diff --quiet "${VERCEL_GIT_PREVIOUS_SHA:-HEAD^}" HEAD -- .';

test('the configured Vercel ignoreCommand builds when the previous commit is missing', () => {
  assert.equal(assertIgnoreCommandBuildsOnMissing(ignoreCommand, { cwd: adminDir }), 1);
});

test('the old raw git diff command fails the missing-commit case', () => {
  const status = runIgnoreCommand(oldIgnoreCommand, {
    cwd: adminDir,
    previousSha: '0000000000000000000000000000000000000000',
  });
  assert.equal(status, 128);
  assert.throws(
    () => assertIgnoreCommandBuildsOnMissing(oldIgnoreCommand, { cwd: adminDir }),
    /exit 128/,
  );
});

test('the configured ignoreCommand still skips an unchanged tree', () => {
  assert.equal(assertIgnoreCommandSkipsUnchanged(ignoreCommand, { cwd: adminDir }), 0);
});

test('the deployed CSP must contain the console directives', () => {
  const csp =
    "default-src 'self'; script-src 'self'; style-src 'self'; " +
    "img-src 'self' data: https://tile.openstreetmap.org; font-src 'self'; " +
    "connect-src 'self' https:; object-src 'none'; base-uri 'self'; " +
    "form-action 'self'; frame-ancestors 'none'";
  assert.doesNotThrow(() => validateCsp(csp));
  assert.throws(() => validateCsp("default-src *; frame-ancestors 'none'"), /missing/);
});

test('all configured security headers are required', () => {
  const headers = new Headers({
    'content-security-policy':
      "default-src 'self'; script-src 'self'; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self' https:; frame-ancestors 'none'",
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'strict-transport-security': 'max-age=31536000; includeSubDomains',
  });
  assert.doesNotThrow(() => validateSecurityHeaders(headers));
  assert.throws(
    () => validateSecurityHeaders(new Headers({ 'x-frame-options': 'SAMEORIGIN' })),
    /Content-Security-Policy/,
  );
});

test('the post-deploy sign-in check uses the console route', () => {
  assert.equal(SIGN_IN_PATH, '/sign-in');
  assert.equal(signInUrl('https://admin.example.com'), 'https://admin.example.com/sign-in');
  const app = readFileSync(path.join(DEFAULT_ADMIN_DIR, 'src/App.tsx'), 'utf8');
  assert.match(app, /<Route path="\/sign-in"/);
});

test('sign-in HTML and API health require the deployed contracts', () => {
  assert.doesNotThrow(() =>
    assertSignInPage({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: '<title>Picky · Operator console</title><div id="root"></div>',
    }),
  );
  assert.throws(
    () =>
      assertSignInPage({
        status: 401,
        contentType: 'text/plain',
        body: 'Forbidden',
      }),
    /deployment protection/i,
  );
  assert.doesNotThrow(() => assertApiHealth(200, { status: 'ok', db: 'ok' }));
  assert.throws(() => assertApiHealth(200, { status: 'ok', db: 'down' }), /database health/);
});

test('the checked-in vercel.json still has an ignore command', () => {
  const config = JSON.parse(readFileSync(path.join(DEFAULT_ADMIN_DIR, 'vercel.json'), 'utf8'));
  assert.equal(typeof config.ignoreCommand, 'string');
});
