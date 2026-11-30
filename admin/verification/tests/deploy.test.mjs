import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { cspViolations } from '../lib/browser.mjs';
import { loadContract } from '../lib/api-surface.mjs';
import { apiBaseFromEnvironment } from '../lib/api-url.mjs';
import {
  ADMIN_ROUTE_PROBES,
  apiBaseUrlFromHealthUrl,
  apiHealthUrlFromBase,
  assertAdminRouteStatus,
  assertApiHealth,
  assertApiProvenance,
  assertBuildApiBase,
  assertBuildDeploymentId,
  assertBuildVersion,
  assertIgnoreCommandBuildsOnMissing,
  assertLoginCorsPreflight,
  assertIgnoreCommandSkipsUnchanged,
  assertSignInPage,
  assetReferences,
  expectedAssetType,
  expectedBuildSha,
  DEFAULT_ADMIN_DIR,
  latestMigrationFile,
  probeAdminRoutes,
  probeLoginCors,
  PRODUCTION_CONSOLE_ORIGIN,
  readVercelIgnoreCommand,
  resolveDeployConfig,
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

function git(cwd, ...args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout.trim();
}

async function initAdminRepo(root) {
  const adminDir = path.join(root, 'admin');
  await mkdir(adminDir, { recursive: true });
  await writeFile(path.join(adminDir, 'vercel.json'), JSON.stringify({ ignoreCommand }));
  git(root, 'init', '--quiet', '--initial-branch=main');
  git(root, 'config', 'user.email', 'smoke@example.test');
  git(root, 'config', 'user.name', 'Smoke Test');
  return adminDir;
}

function commitAll(root, message) {
  git(root, 'add', '.');
  git(root, 'commit', '--quiet', '--no-gpg-sign', '-m', message);
  return git(root, 'rev-parse', 'HEAD');
}

async function makeDepthOneClone(root) {
  const source = path.join(root, 'source');
  const clone = path.join(root, 'clone');
  const sourceAdmin = await initAdminRepo(source);
  await writeFile(path.join(sourceAdmin, 'app.js'), 'first\n');
  const first = commitAll(source, 'first');
  await writeFile(path.join(sourceAdmin, 'app.js'), 'second\n');
  commitAll(source, 'second');

  git(root, 'clone', '--quiet', '--depth', '1', '--no-tags', pathToFileURL(source).href, clone);
  const cloneAdmin = path.join(clone, 'admin');
  assert.equal(git(clone, 'rev-list', '--count', 'HEAD'), '1');
  assert.notEqual(
    spawnSync('git', ['cat-file', '-e', first], { cwd: clone, encoding: 'utf8' }).status,
    0,
  );
  return { cloneAdmin, first };
}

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

test('the ignoreCommand builds in a depth-1 clone missing the previous commit', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'picky-ignore-shallow-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { cloneAdmin, first } = await makeDepthOneClone(root);

  assert.equal(
    runIgnoreCommand(ignoreCommand, { cwd: cloneAdmin, previousSha: first }),
    1,
    'a missing previous commit must build instead of failing the deployment',
  );
  assert.equal(
    runIgnoreCommand(oldIgnoreCommand, { cwd: cloneAdmin, previousSha: first }),
    128,
    'the old raw git diff must still reproduce the bad-object failure',
  );
});

test('the ignoreCommand builds in a depth-1 clone when the previous SHA is unset', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'picky-ignore-unset-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { cloneAdmin } = await makeDepthOneClone(root);

  assert.equal(runIgnoreCommand(ignoreCommand, { cwd: cloneAdmin }), 1);
});

test('the ignoreCommand builds on a root commit with no previous SHA', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'picky-ignore-root-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const adminDir = await initAdminRepo(root);
  await writeFile(path.join(adminDir, 'app.js'), 'only\n');
  commitAll(root, 'root');

  assert.equal(runIgnoreCommand(ignoreCommand, { cwd: adminDir }), 1);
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

test('the deployed build identity matches the expected commit', () => {
  const sha = 'a'.repeat(40);
  assert.equal(
    assertBuildVersion({ build_sha: sha, version: '0.1.0' }, sha),
    `${sha} (0.1.0)`,
  );
  assert.throws(
    () => assertBuildVersion({ build_sha: 'b'.repeat(40), version: '0.1.0' }, sha),
    /does not match/,
  );
  assert.throws(() => assertBuildVersion({ build_sha: sha }, sha), /no version/);
});

test('the built admin API base path must match the expected API base', () => {
  const payload = {
    build_sha: 'a'.repeat(40),
    version: '0.1.0',
    api_base_url: 'https://api.example.com/api/v1/',
  };
  assert.equal(
    assertBuildApiBase(payload, 'https://api.example.com/api/v1'),
    'https://api.example.com/api/v1',
  );
  assert.throws(
    () =>
      assertBuildApiBase(
        { ...payload, api_base_url: 'https://api.example.com/api/v2' },
        'https://api.example.com/api/v1',
      ),
    /API base.*does not match/,
  );
  assert.throws(
    () =>
      assertBuildApiBase(
        { ...payload, api_base_url: 'https://api.example.com/api/v1/extra' },
        'https://api.example.com/api/v1',
      ),
    /does not match/,
  );
  assert.throws(
    () => assertBuildApiBase({ ...payload, api_base_url: '/api/v1' }, 'https://api.example.com/api/v1'),
    /absolute URL/,
  );
  assert.throws(
    () => assertBuildApiBase({ ...payload, api_base_url: undefined }, 'https://api.example.com/api/v1'),
    /api_base_url/,
  );
  assert.throws(
    () =>
      assertBuildApiBase(
        { ...payload, api_base_url: 'https://api.example.com/api/v1?tenant=other' },
        'https://api.example.com/api/v1',
      ),
    /query or fragment/,
  );
});

test('the API health probe is derived from the built API base path', () => {
  assert.equal(
    apiBaseUrlFromHealthUrl('https://api.example.com/api/v1/health'),
    'https://api.example.com/api/v1',
  );
  assert.equal(
    apiBaseUrlFromHealthUrl('https://api.example.com/health'),
    'https://api.example.com',
  );
  assert.equal(
    apiHealthUrlFromBase('https://api.example.com/api/v1/'),
    'https://api.example.com/api/v1/health',
  );
  assert.equal(
    apiHealthUrlFromBase('https://api.example.com'),
    'https://api.example.com/health',
  );
  assert.throws(
    () => apiBaseUrlFromHealthUrl('https://api.example.com/api/v1'),
    /must end with \/health/,
  );
  assert.throws(
    () => apiBaseUrlFromHealthUrl('https://api.example.com/api/v1/health?tenant=other'),
    /query or fragment/,
  );
});

test('the standalone checks resolve the API base from the environment', () => {
  assert.equal(
    apiBaseFromEnvironment({ API_BASE_URL: 'https://api.example.com/api/v1/' }),
    'https://api.example.com/api/v1',
  );
  assert.equal(
    apiBaseFromEnvironment({ VERIFY_API_URL: 'http://127.0.0.1:3100/api/v1' }),
    'http://127.0.0.1:3100/api/v1',
  );
  assert.equal(
    apiBaseFromEnvironment({ API_HEALTH_URL: 'https://api.example.com/api/v1/health' }),
    'https://api.example.com/api/v1',
  );
  assert.equal(apiBaseFromEnvironment({}), 'http://localhost:3000/api/v1');
});

test('the expected API base comes from the configured health endpoint', () => {
  const config = resolveDeployConfig({
    ADMIN_URL: 'https://admin.example.com',
    API_HEALTH_URL: 'https://api.example.com/api/v1/health',
    ADMIN_TEST_EMAIL: 'verify-admin@example.com',
    ADMIN_TEST_PASSWORD: 'dedicated-test-password',
  });
  assert.equal(config.apiHealthUrl, 'https://api.example.com/api/v1/health');
  assert.equal(config.expectedApiBaseUrl, 'https://api.example.com/api/v1');
  assert.deepEqual(config.testAccount, {
    email: 'verify-admin@example.com',
    password: 'dedicated-test-password',
  });
});

test('the authenticated smoke requires dedicated account environment variables', () => {
  assert.throws(
    () =>
      resolveDeployConfig({
        ADMIN_URL: 'https://admin.example.com',
        ADMIN_TEST_PASSWORD: 'dedicated-test-password',
      }),
    /ADMIN_TEST_EMAIL/,
  );
  assert.throws(
    () =>
      resolveDeployConfig({
        ADMIN_URL: 'https://admin.example.com',
        ADMIN_TEST_EMAIL: 'verify-admin@example.com',
      }),
    /ADMIN_TEST_PASSWORD/,
  );
});

test('the built deployment ID must match the deployment that triggered the check', () => {
  const payload = {
    build_sha: 'a'.repeat(40),
    version: '0.1.0',
    api_base_url: 'https://api.example.com/api/v1',
    deployment_id: 'dpl_123',
  };
  assert.equal(assertBuildDeploymentId(payload, 'dpl_123'), 'dpl_123');
  assert.throws(
    () => assertBuildDeploymentId(payload, 'dpl_other'),
    /does not match/,
  );
  assert.throws(
    () => assertBuildDeploymentId({ ...payload, deployment_id: undefined }, 'dpl_123'),
    /deployment_id/,
  );
});

test('the expected build SHA comes from the smoke environment or GitHub', () => {
  const sha = 'a'.repeat(40);
  assert.equal(expectedBuildSha({ EXPECTED_BUILD_SHA: sha }), sha);
  assert.equal(expectedBuildSha({ GITHUB_SHA: sha }), sha);
  assert.throws(() => expectedBuildSha({}), /EXPECTED_BUILD_SHA/);
  assert.throws(() => expectedBuildSha({ EXPECTED_BUILD_SHA: 'not-a-sha' }), /Git SHA/);
});

test('every same-origin script, stylesheet and image is an asset reference', () => {
  const html = [
    '<script type="module" src="/assets/index.js"></script>',
    '<link rel="stylesheet" href="/assets/index.css">',
    '<link rel="icon" href="/berry.svg">',
    '<img src="/berry.svg">',
    '<a href="/ignored">ignored</a>',
    '<script src="https://cdn.example/x.js"></script>',
  ].join('');
  assert.deepEqual(assetReferences(html, 'https://admin.example.com/sign-in'), [
    'https://admin.example.com/assets/index.js',
    'https://admin.example.com/assets/index.css',
    'https://admin.example.com/berry.svg',
  ]);
  assert.equal(expectedAssetType('https://admin.example.com/assets/index.js'), 'javascript');
  assert.equal(expectedAssetType('https://admin.example.com/berry.svg'), 'svg');
});

test('CSP console messages are separated from ordinary console errors', () => {
  const csp = 'Refused to connect to https://api.example because it violates the Content Security Policy';
  assert.deepEqual(cspViolations([csp, 'Failed to load resource']), [csp]);
});

test('the login CORS preflight requires the production console origin', () => {
  assert.equal(
    assertLoginCorsPreflight({
      origin: PRODUCTION_CONSOLE_ORIGIN,
      status: 204,
      allowOrigin: PRODUCTION_CONSOLE_ORIGIN,
    }),
    `HTTP 204; Access-Control-Allow-Origin ${PRODUCTION_CONSOLE_ORIGIN}`,
  );
  assert.throws(
    () =>
      assertLoginCorsPreflight({
        origin: PRODUCTION_CONSOLE_ORIGIN,
        status: 204,
        allowOrigin: null,
      }),
    /no Access-Control-Allow-Origin/,
  );
  assert.throws(
    () =>
      assertLoginCorsPreflight({
        origin: PRODUCTION_CONSOLE_ORIGIN,
        status: 204,
        allowOrigin: 'https://other.example',
      }),
    /expected/,
  );
  assert.throws(
    () =>
      assertLoginCorsPreflight({
        origin: PRODUCTION_CONSOLE_ORIGIN,
        status: 500,
        allowOrigin: PRODUCTION_CONSOLE_ORIGIN,
      }),
    /HTTP 500/,
  );
});

test('the deploy probe sends OPTIONS /auth/login with the production console origin', async () => {
  let seen = null;
  const server = createServer((request, response) => {
    seen = {
      method: request.method,
      url: request.url,
      origin: request.headers.origin,
      requestMethod: request.headers['access-control-request-method'],
      requestHeaders: request.headers['access-control-request-headers'],
    };
    response.writeHead(204, {
      'access-control-allow-origin': PRODUCTION_CONSOLE_ORIGIN,
      'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
    });
    response.end();
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const detail = await probeLoginCors(`http://127.0.0.1:${address.port}/api/v1`);
    assert.deepEqual(seen, {
      method: 'OPTIONS',
      url: '/api/v1/auth/login',
      origin: PRODUCTION_CONSOLE_ORIGIN,
      requestMethod: 'POST',
      requestHeaders: 'content-type',
    });
    assert.match(detail, /HTTP 204/);
    assert.match(detail, /admin-gray-three-78\.vercel\.app/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('unauthenticated admin route probes require 401 and reject a missing route', () => {
  assert.doesNotThrow(() =>
    assertAdminRouteStatus({
      method: 'GET',
      path: '/admin/operations/alerts',
      status: 401,
    }),
  );
  assert.throws(
    () =>
      assertAdminRouteStatus({
        method: 'GET',
        path: '/admin/operations/alerts',
        status: 404,
      }),
    /does not register this route/,
  );
  assert.throws(
    () =>
      assertAdminRouteStatus({
        method: 'GET',
        path: '/admin/operations/alerts',
        status: 200,
      }),
    /expected 401/,
  );
});

test('the deploy probe requests every new admin route without credentials', async () => {
  const seen = [];
  let missing = null;
  const server = createServer((request, response) => {
    seen.push({
      method: request.method,
      url: request.url,
      authorization: request.headers.authorization ?? null,
    });
    response.writeHead(request.url === missing ? 404 : 401, {
      'content-type': 'application/json',
    });
    response.end('{}');
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const apiBase = `http://127.0.0.1:${address.port}/api/v1`;

    assert.equal(await probeAdminRoutes(apiBase), 'alerts 401; verdict 401; trust 401');
    assert.deepEqual(
      seen,
      ADMIN_ROUTE_PROBES.map((probe) => ({
        method: probe.method,
        url: `/api/v1${probe.path}`,
        authorization: null,
      })),
    );

    missing = '/api/v1/admin/users/00000000-0000-4000-8000-000000000000/trust';
    await assert.rejects(() => probeAdminRoutes(apiBase), /does not register this route/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

function matchesDocumentedPath(template, probePath) {
  const pattern = template
    .split(/\{[^}]+\}/)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('[^/]+');
  return new RegExp(`^${pattern}$`).test(probePath);
}

test('every deploy route probe is still documented in the admin contract', () => {
  const contractPath = path.resolve(
    DEFAULT_ADMIN_DIR,
    '..',
    'picky-server',
    'docs',
    'openapi',
    'admin.yaml',
  );
  const paths = loadContract(contractPath)?.paths ?? {};

  for (const probe of ADMIN_ROUTE_PROBES) {
    const documented = Object.entries(paths).some(
      ([template, operations]) =>
        Boolean(operations?.[probe.method.toLowerCase()]) &&
        matchesDocumentedPath(template, probe.path),
    );
    assert.ok(
      documented,
      `${probe.method} ${probe.path} is not documented in admin.yaml; update ADMIN_ROUTE_PROBES when the route moves.`,
    );
  }

  const renamed = {
    ...ADMIN_ROUTE_PROBES[0],
    path: `${ADMIN_ROUTE_PROBES[0].path}-renamed`,
  };
  assert.equal(
    Object.entries(paths).some(
      ([template, operations]) =>
        Boolean(operations?.[renamed.method.toLowerCase()]) &&
        matchesDocumentedPath(template, renamed.path),
    ),
    false,
    'the check must fail when a probe path no longer exists in the contract',
  );
});

test('API provenance requires a build SHA and the latest applied migration', () => {
  const payload = {
    build_sha: 'a'.repeat(40),
    migrations: {
      installed: true,
      applied: 17,
      latest: '0018_audit_query_indexes',
    },
  };

  assert.match(
    assertApiProvenance(payload, '0018_audit_query_indexes'),
    /build a{40}; 17 migrations applied, latest 0018_audit_query_indexes/,
  );
  assert.throws(
    () => assertApiProvenance({ ...payload, build_sha: null }, '0018_audit_query_indexes'),
    /build_sha/,
  );
  assert.throws(
    () => assertApiProvenance({ ...payload, migrations: undefined }, '0018_audit_query_indexes'),
    /migration state/,
  );
  assert.throws(
    () =>
      assertApiProvenance(
        { ...payload, migrations: { installed: false, applied: 0, latest: null } },
        '0018_audit_query_indexes',
      ),
    /migration ledger/,
  );
  assert.doesNotThrow(() =>
    assertApiProvenance(
      { ...payload, migrations: { ...payload.migrations, latest: '0019_next_migration' } },
      '0018_audit_query_indexes',
    ),
  );
  assert.throws(
    () => assertApiProvenance(payload, '0019_next_migration'),
    /expected 0019_next_migration/,
  );
});

test('the expected migration is the newest file in the repository', () => {
  const dir = path.resolve(
    DEFAULT_ADMIN_DIR,
    '..',
    'picky-server',
    'migrations',
  );
  const newest = readdirSync(dir)
    .filter((name) => /\.(sql|js|ts)$/i.test(name))
    .sort()
    .at(-1)
    .replace(/\.(sql|js|ts)$/i, '');
  assert.equal(latestMigrationFile(), newest);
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

test('the post-deploy workflow is driven by Vercel deployment metadata', () => {
  const workflow = readFileSync(
    path.join(DEFAULT_ADMIN_DIR, '..', '.github', 'workflows', 'admin-post-deploy.yml'),
    'utf8',
  );
  assert.match(workflow, /repository_dispatch:/);
  assert.match(workflow, /vercel\.deployment\.ready/);
  assert.match(workflow, /client_payload\.url/);
  assert.match(workflow, /client_payload\.git\.sha/);
  assert.match(workflow, /client_payload\.id/);
  assert.match(workflow, /vercel\/repository-dispatch\/actions\/status@v1/);
  assert.match(workflow, /EXPECTED_DEPLOYMENT_ID/);
  assert.match(workflow, /ADMIN_TEST_EMAIL/);
  assert.match(workflow, /ADMIN_TEST_PASSWORD/);
  assert.doesNotMatch(workflow, /workflow_dispatch/);
  assert.doesNotMatch(workflow, /inputs\.admin_url/);
});

test('the checked-in vercel.json still has an ignore command', () => {
  const config = JSON.parse(readFileSync(path.join(DEFAULT_ADMIN_DIR, 'vercel.json'), 'utf8'));
  assert.equal(typeof config.ignoreCommand, 'string');
});
