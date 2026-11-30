#!/usr/bin/env node
import path from 'node:path';
import { assertAuthenticatedAdmin, assertBrowserSignIn } from './lib/browser.mjs';
import { assertAdminSurfaceMatchesContract } from './lib/api-surface.mjs';
import {
  assertApiHealth,
  assertApiProvenance,
  assertBuildApiBase,
  assertBuildDeploymentId,
  assertBuildVersion,
  assertIgnoreCommandBuildsOnMissing,
  assertIgnoreCommandSkipsUnchanged,
  assertSignInPage,
  apiBaseUrlFromHealthUrl,
  apiHealthUrlFromBase,
  assetReferences,
  probeLoginCors,
  expectedAssetType,
  expectedBuildSha,
  latestMigrationFile,
  probeAdminRoutes,
  readVercelIgnoreCommand,
  resolveDeployConfig,
  signInUrl,
  validateSecurityHeaders,
} from './lib/deploy.mjs';

async function verify(name, run) {
  try {
    const detail = await run();
    console.log(`PASS ${name}: ${detail}`);
    return true;
  } catch (error) {
    console.error(`FAIL ${name}: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
}

function protectionHeaders(bypassSecret, accept = null) {
  const headers = accept ? { Accept: accept } : {};
  if (bypassSecret) {
    headers['x-vercel-protection-bypass'] = bypassSecret;
    headers['x-vercel-set-bypass-cookie'] = 'true';
  }
  return headers;
}

function matchesAssetType(expected, contentType) {
  const type = contentType ?? '';
  if (expected === 'javascript') return /javascript|ecmascript/i.test(type);
  if (expected === 'css') return /text\/css/i.test(type);
  if (expected === 'svg') return /image\/svg\+xml/i.test(type);
  if (expected === 'font') return /font|application\/font|application\/octet-stream/i.test(type);
  if (expected === 'image') return /^image\//i.test(type);
  return true;
}

async function assertAssets(adminUrl, html, bypassSecret) {
  const assets = assetReferences(html, `${adminUrl}/sign-in`);
  if (assets.length === 0) throw new Error('The sign-in page references no assets.');
  for (const asset of assets) {
    const response = await fetch(asset, {
      headers: protectionHeaders(bypassSecret),
      cache: 'no-store',
    });
    if (!response.ok) throw new Error(`Referenced asset ${asset} returned HTTP ${response.status}.`);
    const expected = expectedAssetType(asset);
    const contentType = response.headers.get('content-type');
    if (expected && !matchesAssetType(expected, contentType)) {
      throw new Error(`Referenced asset ${asset} returned ${contentType ?? 'no content type'}.`);
    }
    if ((await response.arrayBuffer()).byteLength === 0) {
      throw new Error(`Referenced asset ${asset} is empty.`);
    }
  }
  return assets.length;
}

async function main() {
  const config = resolveDeployConfig();
  const expectedSha = expectedBuildSha();
  const ignoreCommand = readVercelIgnoreCommand({ cwd: config.cwd });
  const results = [];
  let builtApiHealthUrl = null;

  function requireBuiltApiHealthUrl() {
    if (!builtApiHealthUrl) {
      throw new Error(
        'The built API base is unavailable; the version metadata check must pass before probing health.',
      );
    }
    return builtApiHealthUrl;
  }

  results.push(
    await verify('deployed build identity and API base', async () => {
      const response = await fetch(`${config.adminUrl}/version.json?smoke=${Date.now()}`, {
        headers: protectionHeaders(config.bypassSecret, 'application/json'),
        cache: 'no-store',
      });
      if (!response.ok) {
        throw new Error(`The version endpoint returned HTTP ${response.status}.`);
      }
      const text = await response.text();
      let payload;
      try {
        payload = JSON.parse(text);
      } catch {
        throw new Error('The version endpoint did not return JSON.');
      }
      const identity = assertBuildVersion(payload, expectedSha);
      const apiBase = assertBuildApiBase(payload, config.expectedApiBaseUrl);
      builtApiHealthUrl = apiHealthUrlFromBase(apiBase);
      const deploymentId = config.expectedDeploymentId
        ? `; deployment ${assertBuildDeploymentId(payload, config.expectedDeploymentId)}`
        : '';
      return `${identity}; API ${apiBase}${deploymentId}`;
    }),
  );

  results.push(
    await verify('login CORS preflight for the production console', async () => {
      const apiBase = apiBaseUrlFromHealthUrl(requireBuiltApiHealthUrl());
      return probeLoginCors(apiBase);
    }),
  );

  results.push(
    await verify('Vercel ignoreCommand builds when previous SHA is missing', () => {
      assertIgnoreCommandBuildsOnMissing(ignoreCommand, { cwd: config.cwd });
      return 'exit 1 (build)';
    }),
  );
  results.push(
    await verify('Vercel ignoreCommand skips an unchanged admin tree', () => {
      assertIgnoreCommandSkipsUnchanged(ignoreCommand, { cwd: config.cwd });
      return 'exit 0 (skip)';
    }),
  );

  results.push(
    await verify('admin sign-in page, assets and security headers', async () => {
      const response = await fetch(signInUrl(config.adminUrl), {
        headers: protectionHeaders(config.bypassSecret, 'text/html'),
        redirect: 'manual',
      });
      const body = await response.text();
      assertSignInPage({
        status: response.status,
        contentType: response.headers.get('content-type'),
        body,
      });
      validateSecurityHeaders(response.headers);
      const assets = await assertAssets(config.adminUrl, body, config.bypassSecret);
      return `HTTP ${response.status}; ${assets} assets; CSP and security headers present`;
    }),
  );

  results.push(
    await verify('browser sign-in, CSP and same-origin API health', () =>
      assertBrowserSignIn({
        adminUrl: config.adminUrl,
        apiHealthUrl: `${config.adminUrl}/api/v1/health`,
        bypassSecret: config.bypassSecret,
      }),
    ),
  );

  results.push(
    await verify('authenticated admin login, session and logout', () =>
      assertAuthenticatedAdmin({
        adminUrl: config.adminUrl,
        credentials: config.testAccount,
        protectedPath: '/operations',
        protectedHeading: 'Operations',
        bypassSecret: config.bypassSecret,
      }),
    ),
  );

  results.push(
    await verify('API health, build and migration provenance', async () => {
      const response = await fetch(requireBuiltApiHealthUrl(), {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        throw new Error(`API health returned HTTP ${response.status}.`);
      }
      const payload = await response.json();
      assertApiHealth(response.status, payload);
      const provenance = assertApiProvenance(
        payload,
        latestMigrationFile({ cwd: config.cwd }),
      );
      return `HTTP ${response.status}; status=ok; db=ok; ${provenance}`;
    }),
  );

  results.push(
    await verify('deployed admin surface matches admin.yaml', async () => {
      const apiBase = apiBaseUrlFromHealthUrl(requireBuiltApiHealthUrl());
      const contractPath = path.resolve(
        config.cwd,
        '..',
        'picky-server',
        'docs',
        'openapi',
        'admin.yaml',
      );
      return assertAdminSurfaceMatchesContract({
        apiBaseUrl: apiBase,
        contractPath,
      });
    }),
  );

  results.push(
    await verify('unauthenticated admin routes are served', async () => {
      const apiBase = apiBaseUrlFromHealthUrl(requireBuiltApiHealthUrl());
      return probeAdminRoutes(apiBase);
    }),
  );

  if (results.includes(false)) process.exitCode = 1;
}

await main();
