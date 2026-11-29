#!/usr/bin/env node
import {
  assertApiHealth,
  assertIgnoreCommandBuildsOnMissing,
  assertIgnoreCommandSkipsUnchanged,
  assertSignInPage,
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

function loginHeaders(bypassSecret) {
  const headers = { Accept: 'text/html' };
  if (bypassSecret) {
    headers['x-vercel-protection-bypass'] = bypassSecret;
    headers['x-vercel-set-bypass-cookie'] = 'true';
  }
  return headers;
}

async function main() {
  const config = resolveDeployConfig();
  const ignoreCommand = readVercelIgnoreCommand({ cwd: config.cwd });
  const results = [];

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
    await verify('admin sign-in page and security headers', async () => {
      const response = await fetch(signInUrl(config.adminUrl), {
        headers: loginHeaders(config.bypassSecret),
        redirect: 'manual',
      });
      const body = await response.text();
      assertSignInPage({
        status: response.status,
        contentType: response.headers.get('content-type'),
        body,
      });
      validateSecurityHeaders(response.headers);
      return `HTTP ${response.status}; CSP and security headers present`;
    }),
  );

  results.push(
    await verify('API health', async () => {
      const response = await fetch(config.apiHealthUrl, {
        headers: { Accept: 'application/json' },
      });
      const payload = await response.json();
      assertApiHealth(response.status, payload);
      return `HTTP ${response.status}; status=ok; db=ok`;
    }),
  );

  if (results.includes(false)) process.exitCode = 1;
}

await main();
