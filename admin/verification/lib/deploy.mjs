import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_ADMIN_DIR = path.resolve(
  fileURLToPath(new URL('../..', import.meta.url)),
);

export const SIGN_IN_PATH = '/sign-in';
const MISSING_SHA = '0000000000000000000000000000000000000000';
const DEFAULT_API_HEALTH_URL =
  'https://picky-berry-assistant.vercel.app/api/v1/health';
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

export function resolveDeployConfig(env = process.env, { cwd = DEFAULT_ADMIN_DIR } = {}) {
  return {
    adminUrl: httpUrl(required(env, 'ADMIN_URL'), 'ADMIN_URL'),
    apiHealthUrl: httpUrl(
      env.API_HEALTH_URL?.trim() || DEFAULT_API_HEALTH_URL,
      'API_HEALTH_URL',
    ),
    bypassSecret: env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim() || null,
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

export function assertApiHealth(status, payload) {
  if (status !== 200) throw new Error(`API health returned HTTP ${status}.`);
  if (payload?.status !== 'ok') {
    throw new Error(`API health status is ${payload?.status ?? 'missing'}, expected ok.`);
  }
  if (payload?.db !== 'ok') {
    throw new Error(`API database health is ${payload?.db ?? 'missing'}, expected ok.`);
  }
}
