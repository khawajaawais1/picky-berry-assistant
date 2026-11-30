import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_ADMIN_DIR = path.resolve(
  fileURLToPath(new URL('../..', import.meta.url)),
);

export const SIGN_IN_PATH = '/sign-in';
const MISSING_SHA = '0000000000000000000000000000000000000000';
const BUILD_SHA_PATTERN = /^[0-9a-f]{7,40}$/i;
/** node-pg-migrate loads .sql, .js and .ts migrations from the same directory. */
const MIGRATION_FILE_PATTERN = /\.(sql|js|ts)$/i;
const ASSET_TAG_PATTERN =
  /<(?:script|link|img|source)\b[^>]*\b(?:src|href)\s*=\s*["']([^"']+)["'][^>]*>/gi;
const DEFAULT_API_HEALTH_URL =
  'https://picky-berry-assistant.vercel.app/api/v1/health';

/** The stable origin users load; Vercel deployment URLs are deployment-specific. */
export const PRODUCTION_CONSOLE_ORIGIN =
  'https://admin-gray-three-78.vercel.app';
const API_HEALTH_PATH = '/health';
const REQUIRED_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "frame-ancestors 'none'",
  "connect-src 'self' https:",
  "img-src 'self' data: https://tile.openstreetmap.org",
];
const REQUIRED_HEADERS = [
  ['x-content-type-options', 'nosniff'],
  ['x-frame-options', 'DENY'],
  ['referrer-policy', 'no-referrer'],
];

function required(env, name) {
  const value = typeof env[name] === 'string' ? env[name].trim() : '';
  if (!value) throw new Error(`${name} is required for the post-deploy smoke.`);
  return value;
}

function httpUrl(value, name) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be an http(s) URL.`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${name} must be an http(s) URL.`);
  }
  return url.href.replace(/\/+$/, '');
}

function normalizeApiBase(value, name) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} is not an absolute URL: ${value}.`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${name} must be an http(s) URL: ${value}.`);
  }
  if (url.search || url.hash) {
    throw new Error(`${name} must not include a query or fragment: ${value}.`);
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}

export function apiBaseUrlFromHealthUrl(healthUrl) {
  const normalized = httpUrl(healthUrl, 'API_HEALTH_URL');
  const url = new URL(normalized);
  if (url.search || url.hash) {
    throw new Error('API_HEALTH_URL must not include a query or fragment.');
  }
  if (!url.pathname.endsWith(API_HEALTH_PATH)) {
    throw new Error(`API_HEALTH_URL must end with ${API_HEALTH_PATH}; got ${url.pathname}.`);
  }
  return normalizeApiBase(
    `${url.origin}${url.pathname.slice(0, -API_HEALTH_PATH.length)}`,
    'The expected API base',
  );
}

export function apiHealthUrlFromBase(apiBaseUrl) {
  return `${normalizeApiBase(apiBaseUrl, 'API base')}${API_HEALTH_PATH}`;
}

export function resolveDeployConfig(env = process.env, { cwd = DEFAULT_ADMIN_DIR } = {}) {
  const apiHealthUrl = httpUrl(
    env.API_HEALTH_URL?.trim() || DEFAULT_API_HEALTH_URL,
    'API_HEALTH_URL',
  );
  return {
    adminUrl: httpUrl(required(env, 'ADMIN_URL'), 'ADMIN_URL'),
    apiHealthUrl,
    expectedApiBaseUrl: apiBaseUrlFromHealthUrl(apiHealthUrl),
    bypassSecret: env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim() || null,
    expectedDeploymentId: env.EXPECTED_DEPLOYMENT_ID?.trim() || null,
    testAccount: {
      email: required(env, 'ADMIN_TEST_EMAIL'),
      password: required(env, 'ADMIN_TEST_PASSWORD'),
    },
    cwd,
  };
}

export function readVercelIgnoreCommand({ cwd = DEFAULT_ADMIN_DIR } = {}) {
  const config = JSON.parse(readFileSync(path.join(cwd, 'vercel.json'), 'utf8'));
  if (typeof config.ignoreCommand !== 'string' || !config.ignoreCommand.trim()) {
    throw new Error('admin/vercel.json has no ignoreCommand to verify.');
  }
  return config.ignoreCommand;
}

export function runIgnoreCommand(
  command,
  { cwd = DEFAULT_ADMIN_DIR, previousSha = '' } = {},
) {
  const result = spawnSync('sh', ['-c', command], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, VERCEL_GIT_PREVIOUS_SHA: previousSha },
  });
  if (result.error) throw new Error(`Could not run ignoreCommand: ${result.error.message}`);
  return result.status ?? 1;
}

export function assertIgnoreCommandBuildsOnMissing(
  command,
  { cwd = DEFAULT_ADMIN_DIR } = {},
) {
  const status = runIgnoreCommand(command, { cwd, previousSha: MISSING_SHA });
  if (status !== 1) {
    throw new Error(
      `ignoreCommand exit ${status} for a missing previous commit; Vercel expects 1 to build.`,
    );
  }
  return status;
}

export function assertIgnoreCommandSkipsUnchanged(
  command,
  { cwd = DEFAULT_ADMIN_DIR } = {},
) {
  const status = runIgnoreCommand(command, { cwd, previousSha: 'HEAD' });
  if (status !== 0) {
    throw new Error(
      `ignoreCommand exit ${status} for an unchanged tree; Vercel expects 0 to skip.`,
    );
  }
  return status;
}

export function signInUrl(adminUrl) {
  return `${adminUrl}${SIGN_IN_PATH}`;
}

export function expectedBuildSha(env = process.env) {
  const value = env.EXPECTED_BUILD_SHA?.trim() || env.GITHUB_SHA?.trim();
  if (!value) {
    throw new Error('EXPECTED_BUILD_SHA (or GITHUB_SHA) is required for the build identity check.');
  }
  if (!BUILD_SHA_PATTERN.test(value)) {
    throw new Error(`EXPECTED_BUILD_SHA must be a 7–40 character Git SHA; got ${value}.`);
  }
  return value;
}

function sameCommit(actual, expected) {
  const a = actual.toLowerCase();
  const e = expected.toLowerCase();
  return a === e || (a.length >= 7 && e.startsWith(a)) || (e.length >= 7 && a.startsWith(e));
}

export function assertBuildVersion(payload, expectedSha) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('The deployed version endpoint did not return a JSON object.');
  }
  const actual = typeof payload.build_sha === 'string' ? payload.build_sha.trim() : '';
  const version = typeof payload.version === 'string' ? payload.version.trim() : '';
  if (!BUILD_SHA_PATTERN.test(actual)) {
    throw new Error(`The deployed version endpoint has no valid build_sha; got ${actual || 'missing'}.`);
  }
  if (!version) {
    throw new Error('The deployed version endpoint has no version.');
  }
  if (!sameCommit(actual, expectedSha)) {
    throw new Error(`The deployed commit ${actual} does not match expected ${expectedSha}.`);
  }
  return `${actual} (${version})`;
}

export function assertBuildDeploymentId(payload, expectedId) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('The deployed version endpoint did not return a JSON object.');
  }
  if (!expectedId) {
    throw new Error('EXPECTED_DEPLOYMENT_ID is required for the deployment identity check.');
  }
  const actual = typeof payload.deployment_id === 'string' ? payload.deployment_id.trim() : '';
  if (!actual) {
    throw new Error('The deployed version endpoint has no deployment_id.');
  }
  if (actual !== expectedId) {
    throw new Error(`The deployed deployment ID ${actual} does not match expected ${expectedId}.`);
  }
  return actual;
}

export function assertBuildApiBase(payload, expectedBaseUrl) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('The deployed version endpoint did not return a JSON object.');
  }
  const base = typeof payload.api_base_url === 'string' ? payload.api_base_url.trim() : '';
  if (!base) {
    throw new Error('The deployed version endpoint has no api_base_url.');
  }
  const actual = normalizeApiBase(base, 'The deployed api_base_url');
  const expected = normalizeApiBase(expectedBaseUrl, 'The expected API base');
  if (actual !== expected) {
    throw new Error(
      `The built admin API base ${actual} does not match expected ${expected}.`,
    );
  }
  return actual;
}

export function assetReferences(html, pageUrl) {
  const base = new URL(pageUrl);
  const references = new Map();
  for (const match of html.matchAll(ASSET_TAG_PATTERN)) {
    const value = match[1];
    if (!value || value.startsWith('data:') || value.startsWith('#')) continue;
    let asset;
    try {
      asset = new URL(value, base);
    } catch {
      continue;
    }
    if (asset.origin !== base.origin) continue;
    references.set(asset.href, asset.href);
  }
  return [...references.values()];
}

export function expectedAssetType(assetUrl) {
  const pathname = new URL(assetUrl).pathname.toLowerCase();
  if (pathname.endsWith('.js') || pathname.endsWith('.mjs')) return 'javascript';
  if (pathname.endsWith('.css')) return 'css';
  if (pathname.endsWith('.svg')) return 'svg';
  if (pathname.endsWith('.woff') || pathname.endsWith('.woff2') || pathname.endsWith('.ttf')) {
    return 'font';
  }
  if (/\.(?:png|jpe?g|webp|gif|ico)$/i.test(pathname)) return 'image';
  return null;
}

export function validateCsp(value) {
  if (!value) throw new Error('The deployed page has no Content-Security-Policy header.');
  for (const requiredPart of REQUIRED_CSP) {
    if (!value.includes(requiredPart)) {
      throw new Error(`Content-Security-Policy is missing ${requiredPart}.`);
    }
  }
}

function headerValue(headers, name) {
  if (typeof headers?.get === 'function') return headers.get(name);
  return headers?.[name] ?? headers?.[name.toLowerCase()] ?? null;
}

export function validateSecurityHeaders(headers) {
  validateCsp(headerValue(headers, 'content-security-policy'));
  for (const [name, expected] of REQUIRED_HEADERS) {
    const value = headerValue(headers, name);
    if (value !== expected) {
      throw new Error(`${name} must be ${expected}; got ${value ?? 'missing'}.`);
    }
  }
  const permissions = headerValue(headers, 'permissions-policy');
  for (const directive of ['camera=()', 'microphone=()', 'geolocation=()']) {
    if (!permissions?.includes(directive)) {
      throw new Error(`Permissions-Policy is missing ${directive}.`);
    }
  }
  const hsts = headerValue(headers, 'strict-transport-security');
  if (!hsts?.includes('max-age=31536000')) {
    throw new Error('Strict-Transport-Security is missing max-age=31536000.');
  }
}

export function assertSignInPage({ status, contentType, body }) {
  if (status !== 200) {
    const hint =
      status === 401 || status === 403 || (status >= 300 && status < 400)
        ? ' Deployment protection is active; set VERCEL_AUTOMATION_BYPASS_SECRET.'
        : '';
    throw new Error(`Admin sign-in page returned HTTP ${status}.${hint}`);
  }
  if (!contentType?.toLowerCase().includes('text/html')) {
    throw new Error(`Admin sign-in page returned ${contentType ?? 'no content type'}, not HTML.`);
  }
  if (!body.includes('<title>Picky · Operator console</title>')) {
    throw new Error('Admin sign-in page is missing the expected document title.');
  }
  if (!body.includes('id="root"')) {
    throw new Error('Admin sign-in page is missing the SPA root element.');
  }
}

export function latestMigrationFile({ cwd = DEFAULT_ADMIN_DIR } = {}) {
  const dir = path.resolve(cwd, '..', 'picky-server', 'migrations');
  let files;
  try {
    files = readdirSync(dir)
      .filter((name) => MIGRATION_FILE_PATTERN.test(name))
      .sort();
  } catch {
    throw new Error(`Cannot read the migrations directory at ${dir}.`);
  }
  if (files.length === 0) throw new Error(`No migrations found in ${dir}.`);
  return files[files.length - 1].replace(MIGRATION_FILE_PATTERN, '');
}

function normalizeMigrationName(value) {
  return typeof value === 'string'
    ? value.trim().replace(MIGRATION_FILE_PATTERN, '')
    : '';
}

function migrationNumber(name) {
  const match = /^(\d{4})_/.exec(name);
  return match ? Number(match[1]) : null;
}

/** Only an older applied migration is drift; an equal or newer one is not. */
function migrationIsBehind(latest, expected) {
  if (!latest) return true;
  if (latest === expected) return false;
  const latestNumber = migrationNumber(latest);
  const expectedNumber = migrationNumber(expected);
  if (latestNumber !== null && expectedNumber !== null) {
    return latestNumber < expectedNumber;
  }
  return latest < expected;
}

/** The deployed API must say which build it is and how far its schema is. */
export function assertApiProvenance(payload, expectedMigration) {
  const sha =
    typeof payload?.build_sha === 'string' ? payload.build_sha.trim() : '';
  if (!BUILD_SHA_PATTERN.test(sha)) {
    throw new Error(
      `API health reports no valid build_sha; got ${sha || 'missing'}.`,
    );
  }
  const migrations = payload?.migrations;
  if (!migrations || typeof migrations !== 'object') {
    throw new Error('API health reports no migration state.');
  }
  if (migrations.installed !== true) {
    throw new Error(
      'The API database has no migration ledger; run npm run db:migrate.',
    );
  }
  const latest = normalizeMigrationName(migrations.latest);
  const expected = normalizeMigrationName(expectedMigration);
  if (expected && migrationIsBehind(latest, expected)) {
    throw new Error(
      `The API database is at ${latest || 'no applied migration'}, expected ${expected}.`,
    );
  }
  return `build ${sha}; ${migrations.applied} migrations applied, latest ${migrations.latest}`;
}

/**
 * Admin routes the console calls that a stale build would answer with 404.
 * `/docs-json` is the deployment's bundled contract, so it can list a route
 * whose controller is missing from the running build; only a request proves it.
 */
export const ADMIN_ROUTE_PROBES = [
  { label: 'alerts', method: 'GET', path: '/admin/operations/alerts' },
  {
    label: 'verdict',
    method: 'POST',
    path: '/admin/reports/00000000-0000-4000-8000-000000000000/verdict',
  },
  {
    label: 'trust',
    method: 'PATCH',
    path: '/admin/users/00000000-0000-4000-8000-000000000000/trust',
  },
];

/** A probe proves the route exists only when the API refuses it without credentials. */
export function assertAdminRouteStatus({ method, path, status }) {
  if (status === 404) {
    throw new Error(
      `${method} ${path} returned HTTP 404; the deployed API does not register this route even if /docs-json lists it.`,
    );
  }
  if (status !== 401) {
    throw new Error(
      `${method} ${path} returned HTTP ${status}, expected 401 without credentials.`,
    );
  }
}

export async function probeAdminRoutes(apiBaseUrl, { fetchImpl = fetch } = {}) {
  const base = normalizeApiBase(apiBaseUrl, 'API base');
  const results = [];
  for (const probe of ADMIN_ROUTE_PROBES) {
    const response = await fetchImpl(`${base}${probe.path}`, {
      method: probe.method,
      headers: { Accept: 'application/json' },
      redirect: 'manual',
      cache: 'no-store',
    });
    assertAdminRouteStatus({ ...probe, status: response.status });
    results.push(`${probe.label} 401`);
  }
  return results.join('; ');
}

export function assertApiHealth(status, payload) {
  if (status !== 200) throw new Error(`API health returned HTTP ${status}.`);
  if (payload?.status !== 'ok') {
    throw new Error(`API health status is ${payload?.status ?? 'missing'}, expected ok.`);
  }
  if (payload?.db !== 'ok') {
    throw new Error(`API database health is ${payload?.db ?? 'missing'}, expected ok.`);
  }
}

export function assertLoginCorsPreflight({ origin, status, allowOrigin }) {
  if (status < 200 || status >= 300) {
    throw new Error(`The login CORS preflight returned HTTP ${status}.`);
  }
  if (!allowOrigin) {
    throw new Error(
      `The login CORS preflight for ${origin} returned no Access-Control-Allow-Origin.`,
    );
  }
  if (allowOrigin !== origin) {
    throw new Error(
      `The login CORS preflight allowed ${allowOrigin}, expected ${origin}.`,
    );
  }
  return `HTTP ${status}; Access-Control-Allow-Origin ${allowOrigin}`;
}

/** Proves the browser can preflight the JSON login POST from the deployed console. */
export async function probeLoginCors(apiBaseUrl) {
  const origin = PRODUCTION_CONSOLE_ORIGIN;
  const loginUrl = `${normalizeApiBase(apiBaseUrl, 'API base')}/auth/login`;
  const response = await fetch(loginUrl, {
    method: 'OPTIONS',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type',
    },
    cache: 'no-store',
  });
  return assertLoginCorsPreflight({
    origin,
    status: response.status,
    allowOrigin: response.headers.get('access-control-allow-origin'),
  });
}
