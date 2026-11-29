#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { publicConfig, resolveConfig } from './lib/config.mjs';
import { buildSummary, redact } from './lib/evidence.mjs';
import { buildRoutes } from './lib/routes.mjs';

const SESSION_KEY = 'picky.admin.session.v1';
const FATAL_CONSOLE = /Failed to load resource/i;

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

async function requestJson(apiUrl, pathname, { method = 'GET', token, body } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${apiUrl}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let parsed = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }
  return {
    status: response.status,
    ok: response.ok,
    body: parsed,
    requestId: response.headers.get('x-request-id'),
  };
}

async function login(apiUrl, email, password, expectedRole) {
  const result = await requestJson(apiUrl, '/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  requireValue(
    result.ok,
    `Login as ${email} failed with HTTP ${result.status}: ${result.body?.error?.message ?? 'no message'}`,
  );
  const payload = result.body;
  requireValue(payload?.access_token, `Login as ${email} returned no access token.`);
  requireValue(
    payload?.user?.role === expectedRole,
    `Expected ${email} to have role ${expectedRole}, got ${payload?.user?.role}.`,
  );
  return {
    access_token: payload.access_token,
    refresh_token: payload.refresh_token,
    expires_at: Date.now() + Number(payload.expires_in ?? 900) * 1000,
    user: payload.user,
  };
}

async function apiCheck(name, run) {
  try {
    return { name, status: 'pass', detail: await run() };
  } catch (error) {
    return {
      name,
      status: 'fail',
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}

function fatalConsoleErrors(errors) {
  return errors.filter((text) => !FATAL_CONSOLE.test(text));
}

function fatalRequests(requests) {
  return requests.filter((request) => {
    if (!request.url.includes('/api/')) return false;
    if (request.url.includes('/admin/ml/health')) return false;
    return (
      request.status === 401 ||
      request.status === 403 ||
      (typeof request.status === 'number' && request.status >= 500)
    );
  });
}

function observe(page) {
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) {
      failedRequests.push({
        url: response.url(),
        status: response.status(),
        method: response.request().method(),
      });
    }
  });
  page.on('requestfailed', (request) => {
    failedRequests.push({
      url: request.url(),
      error: request.failure()?.errorText ?? 'request failed',
      method: request.method(),
    });
  });
  return { consoleErrors, pageErrors, failedRequests };
}

async function visit(context, target, evidenceDir, screenshotName, config) {
  const page = await context.newPage();
  const observations = observe(page);
  const started = Date.now();
  let screenshot = null;
  let error = null;
  let heading = null;
  let finalPath = null;

  try {
    await page.goto(`${config.adminUrl}${target.path}`, {
      waitUntil: 'domcontentloaded',
      timeout: config.timeoutMs,
    });
    if (target.finalPath) {
      await page.waitForURL(
        (url) => url.pathname === target.finalPath,
        { timeout: config.timeoutMs },
      );
    }
    if (target.heading) {
      const headline = page.locator('h1').first();
      await headline.waitFor({ state: 'visible', timeout: config.timeoutMs });
      heading = (await headline.textContent())?.trim() ?? null;
      requireValue(
        heading?.replace(/\s+/g, ' ') === target.heading.replace(/\s+/g, ' '),
        `Expected heading "${target.heading}", got "${heading}".`,
      );
    }
    for (const marker of target.markers ?? []) {
      await page
        .getByText(marker, { exact: false })
        .filter({ visible: true })
        .first()
        .waitFor({ state: 'visible', timeout: config.timeoutMs });
    }
    if (target.title) {
      await page.waitForFunction(
        (expected) => document.title === expected,
        target.title,
        { timeout: config.timeoutMs },
      );
    }
    if (target.check) await target.check(page);
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(250);
    finalPath = new URL(page.url()).pathname;
    if (target.finalPath) {
      requireValue(
        finalPath === target.finalPath,
        `Expected redirect to ${target.finalPath}, stayed on ${finalPath}.`,
      );
    }
  } catch (cause) {
    error = cause instanceof Error ? cause.message : String(cause);
    try {
      finalPath = new URL(page.url()).pathname;
    } catch {
      finalPath = null;
    }
  }

  const screenshotRel = path.posix.join('screenshots', screenshotName);
  try {
    await mkdir(path.join(evidenceDir, 'screenshots'), { recursive: true });
    await page.screenshot({
      path: path.join(evidenceDir, screenshotRel),
      fullPage: true,
    });
    screenshot = screenshotRel;
  } catch {
    screenshot = null;
  }

  const fatalConsole = fatalConsoleErrors(observations.consoleErrors);
  const fatalNetwork = fatalRequests(observations.failedRequests);
  const status =
    error || fatalConsole.length > 0 || observations.pageErrors.length > 0 || fatalNetwork.length > 0
      ? 'fail'
      : 'pass';

  await page.close();
  return {
    id: target.id,
    path: target.path,
    finalPath,
    description: target.description,
    status,
    heading,
    markers: target.markers ?? [],
    screenshot,
    consoleErrors: observations.consoleErrors,
    pageErrors: observations.pageErrors,
    failedRequests: observations.failedRequests,
    error,
    durationMs: Date.now() - started,
  };
}

async function main() {
  const startedAt = new Date();
  const config = resolveConfig(process.env, {
    headed: process.argv.includes('--headed'),
    startedAt,
  });
  const fixtures = JSON.parse(await readFile(config.fixturesPath, 'utf8'));
  const routes = buildRoutes({
    ...fixtures,
    user: {
      id: fixtures.users.picker_id,
      email: fixtures.users.picker_email,
    },
    admin_email: config.credentials.admin.email,
  });

  await mkdir(path.join(config.evidenceDir, 'screenshots'), { recursive: true });
  await writeFile(
    path.join(config.evidenceDir, 'fixtures.json'),
    `${JSON.stringify(fixtures, null, 2)}\n`,
    'utf8',
  );

  const adminSession = await login(
    config.apiUrl,
    config.credentials.admin.email,
    config.credentials.admin.password,
    'admin',
  );
  const pickerSession = await login(
    config.apiUrl,
    config.credentials.picker.email,
    config.credentials.picker.password,
    'picker',
  );

  const apiChecks = [];
  apiChecks.push({
    name: 'admin session',
    status: 'pass',
    detail: `${adminSession.user.email} signed in with role admin`,
  });
  apiChecks.push({
    name: 'non-admin session',
    status: 'pass',
    detail: `${pickerSession.user.email} signed in with role picker`,
  });

  const reads = [
    '/admin/overview',
    '/admin/operations/health',
    '/admin/operations/alerts',
    '/admin/map',
    '/admin/zones',
    `/admin/zones/${fixtures.zone.id}`,
    '/admin/jobs',
    '/admin/reports',
    '/admin/users',
    `/admin/users/${fixtures.users.picker_id}`,
    '/admin/analytics',
    '/admin/audit',
    '/admin/ml/health',
  ];

  for (const pathname of reads) {
    apiChecks.push(
      await apiCheck(`authorization: ${pathname}`, async () => {
        const admin = await requestJson(config.apiUrl, pathname, {
          token: adminSession.access_token,
        });
        const anonymous = await requestJson(config.apiUrl, pathname);
        const picker = await requestJson(config.apiUrl, pathname, {
          token: pickerSession.access_token,
        });
        requireValue(
          admin.status === 200,
          `admin expected 200, got ${admin.status}`,
        );
        requireValue(
          anonymous.status === 401,
          `anonymous expected 401, got ${anonymous.status}`,
        );
        requireValue(
          picker.status === 403,
          `picker expected 403, got ${picker.status}`,
        );
        return 'admin 200 · anonymous 401 · picker 403';
      }),
    );
  }

  apiChecks.push(
    await apiCheck('fixture: hidden and visible report filters', async () => {
      const query = `?zone_id=${encodeURIComponent(fixtures.zone.id)}&page_size=50`;
      const hidden = await requestJson(
        config.apiUrl,
        `/admin/reports${query}&visibility=hidden`,
        { token: adminSession.access_token },
      );
      const visible = await requestJson(
        config.apiUrl,
        `/admin/reports${query}&visibility=visible`,
        { token: adminSession.access_token },
      );
      requireValue(hidden.status === 200 && visible.status === 200, 'report filters did not return 200');
      const hiddenIds = (hidden.body?.reports ?? []).map((report) => report.id);
      const visibleIds = (visible.body?.reports ?? []).map((report) => report.id);
      requireValue(
        hiddenIds.length === 1 && hiddenIds[0] === fixtures.reports.hidden_id,
        `hidden filter returned ${JSON.stringify(hiddenIds)}`,
      );
      requireValue(
        visibleIds.includes(fixtures.reports.visible_id) &&
          visibleIds.includes(fixtures.reports.duplicate_ids[0]) &&
          !visibleIds.includes(fixtures.reports.hidden_id),
        `visible filter returned ${JSON.stringify(visibleIds)}`,
      );
      return `${hiddenIds.length} hidden · ${visibleIds.length} visible`;
    }),
  );

  apiChecks.push(
    await apiCheck('fixture: stale score, duplicates and expired lease health', async () => {
      const health = await requestJson(config.apiUrl, '/admin/operations/health', {
        token: adminSession.access_token,
      });
      requireValue(health.status === 200, `health returned ${health.status}`);
      const checks = new Map(
        (health.body?.checks ?? []).map((check) => [check.id, check]),
      );
      const stale = checks.get('stale-scores');
      const duplicates = checks.get('duplicate-reports');
      const leases = checks.get('queue-leases');
      requireValue(stale && stale.status !== 'ok', `stale-scores was ${stale?.status}`);
      requireValue(
        duplicates && duplicates.status !== 'ok',
        `duplicate-reports was ${duplicates?.status}`,
      );
      requireValue(
        leases?.status === 'fail',
        `queue-leases was ${leases?.status}`,
      );
      requireValue(
        String(leases.detail).toLowerCase().includes('expired lease'),
        'queue-leases detail did not mention the expired lease',
      );
      return `stale ${stale.status} · duplicates ${duplicates.status} · leases ${leases.status}`;
    }),
  );

  apiChecks.push(
    await apiCheck('fixture: failed job is visible with its error', async () => {
      const jobs = await requestJson(
        config.apiUrl,
        '/admin/jobs?status=failed&page_size=100',
        { token: adminSession.access_token },
      );
      requireValue(jobs.status === 200, `jobs returned ${jobs.status}`);
      const job = (jobs.body?.jobs ?? []).find(
        (item) => item.id === fixtures.jobs.failed_id,
      );
      requireValue(job, `failed job ${fixtures.jobs.failed_id} was not listed`);
      requireValue(job.status === 'failed', `job status was ${job.status}`);
      requireValue(
        job.last_error === fixtures.markers.failed_error,
        `last_error was ${job.last_error}`,
      );
      return `job #${job.id} failed with ${job.last_error}`;
    }),
  );

  apiChecks.push(
    await apiCheck('fixture: expired lease is stuck in the queue', async () => {
      const jobs = await requestJson(
        config.apiUrl,
        '/admin/jobs?status=running&page_size=100',
        { token: adminSession.access_token },
      );
      requireValue(jobs.status === 200, `jobs returned ${jobs.status}`);
      const job = (jobs.body?.jobs ?? []).find(
        (item) => item.id === fixtures.jobs.expired_lease_id,
      );
      requireValue(job, `expired-lease job ${fixtures.jobs.expired_lease_id} was not listed`);
      requireValue(job.stuck === true, 'expired-lease job was not marked stuck');
      requireValue(job.lease_expired === true, 'expired-lease job did not report lease_expired');
      requireValue(Number(jobs.body.stuck_count) >= 1, 'stuck_count was 0');
      return `job #${job.id} stuck for ${job.stuck_for_seconds}s`;
    }),
  );

  apiChecks.push(
    await apiCheck('fixture: deleted account is gone from active reads', async () => {
      const list = await requestJson(
        config.apiUrl,
        `/admin/users?q=${encodeURIComponent(fixtures.users.deleted_email)}`,
        { token: adminSession.access_token },
      );
      requireValue(list.status === 200, `users returned ${list.status}`);
      requireValue(list.body?.total === 0, `deleted account still matched: ${list.body?.total}`);
      const detail = await requestJson(
        config.apiUrl,
        `/admin/users/${fixtures.users.deleted_id}`,
        { token: adminSession.access_token },
      );
      requireValue(detail.status === 404, `deleted account detail returned ${detail.status}`);
      return 'list total 0 · detail 404';
    }),
  );

  const browser = await chromium.launch({ headless: !config.headed });
  const adminContext = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  await adminContext.addInitScript(
    ({ key, session }) => {
      window.sessionStorage.setItem(key, JSON.stringify(session));
    },
    { key: SESSION_KEY, session: adminSession },
  );
  const signedOutContext = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const pickerContext = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  await pickerContext.addInitScript(
    ({ key, session }) => {
      window.sessionStorage.setItem(key, JSON.stringify(session));
    },
    { key: SESSION_KEY, session: pickerSession },
  );

  const routeResults = [];
  for (const [index, route] of routes.entries()) {
    const context = route.auth === 'public' ? signedOutContext : adminContext;
    const screenshotName = `${String(index + 1).padStart(2, '0')}-${route.id}.png`;
    const result = await visit(context, route, config.evidenceDir, screenshotName, config);
    routeResults.push(result);
    console.log(`route ${result.status.toUpperCase()} ${route.path}`);
  }

  const edgeChecks = [];
  edgeChecks.push(
    await visit(
      adminContext,
      {
        id: 'moderation-hidden-filter',
        path: `/moderation?zone_id=${encodeURIComponent(fixtures.zone.id)}&visibility=hidden`,
        description: 'hidden report filter shows the hidden fixture',
        heading: 'Moderation triage',
        markers: ['Admin hidden'],
        check: async (page) => {
          await page
            .getByTitle(fixtures.reports.hidden_id)
            .waitFor({ state: 'visible', timeout: config.timeoutMs });
          requireValue(
            (await page.getByTitle(fixtures.reports.visible_id).count()) === 0,
            'visible report leaked into the hidden filter',
          );
        },
      },
      config.evidenceDir,
      'edge-hidden-filter.png',
      config,
    ).then((result) => ({
      name: 'ui: hidden report filter',
      status: result.status,
      detail: result.error ?? 'hidden fixture rendered with Admin hidden badge',
      screenshot: result.screenshot,
    })),
  );

  edgeChecks.push(
    await visit(
      adminContext,
      {
        id: 'moderation-visible-filter',
        path: `/moderation?zone_id=${encodeURIComponent(fixtures.zone.id)}&visibility=visible`,
        description: 'visible report filter excludes the hidden fixture',
        heading: 'Moderation triage',
        markers: ['Visible'],
        check: async (page) => {
          await page
            .getByTitle(fixtures.reports.visible_id)
            .waitFor({ state: 'visible', timeout: config.timeoutMs });
          requireValue(
            (await page.getByTitle(fixtures.reports.hidden_id).count()) === 0,
            'hidden report leaked into the visible filter',
          );
        },
      },
      config.evidenceDir,
      'edge-visible-filter.png',
      config,
    ).then((result) => ({
      name: 'ui: visible report filter',
      status: result.status,
      detail: result.error ?? 'visible fixture rendered and hidden report was absent',
      screenshot: result.screenshot,
    })),
  );

  edgeChecks.push(
    await visit(
      adminContext,
      {
        id: 'deleted-account-filter',
        path: '/users',
        description: 'deleted account search returns no active account',
        heading: 'Accounts',
        markers: ['Change role'],
        check: async (page) => {
          await page.locator('#user-search').fill(fixtures.users.deleted_email);
          await page
            .getByText('No accounts match')
            .filter({ visible: true })
            .first()
            .waitFor({ state: 'visible', timeout: config.timeoutMs });
          const body = await page.locator('body').innerText();
          requireValue(
            !body.includes(fixtures.users.deleted_email),
            'deleted account email appeared in the active accounts list',
          );
        },
      },
      config.evidenceDir,
      'edge-deleted-account.png',
      config,
    ).then((result) => ({
      name: 'ui: deleted account filter',
      status: result.status,
      detail: result.error ?? 'deleted account email was absent from active reads',
      screenshot: result.screenshot,
    })),
  );

  edgeChecks.push(
    await visit(
      pickerContext,
      {
        id: 'non-admin-session',
        path: '/',
        finalPath: '/sign-in',
        description: 'a stored non-admin session is refused by the console',
        heading: 'The operator side of the berry map.',
        markers: ['Admin access'],
      },
      config.evidenceDir,
      'edge-non-admin-session.png',
      config,
    ).then((result) => ({
      name: 'ui: non-admin session gate',
      status: result.status,
      detail: result.error ?? 'picker session landed on sign-in and never entered the shell',
      screenshot: result.screenshot,
    })),
  );

  await browser.close();

  const endedAt = new Date().toISOString();
  const summary = buildSummary({
    startedAt: startedAt.toISOString(),
    endedAt,
    config: publicConfig(config),
    fixtures,
    routes: routeResults,
    apiChecks,
    edgeChecks,
  });

  await writeFile(
    path.join(config.evidenceDir, 'summary.md'),
    summary.markdown,
    'utf8',
  );
  await writeFile(
    path.join(config.evidenceDir, 'results.json'),
    `${JSON.stringify(
      redact({
        ok: summary.ok,
        counts: summary.counts,
        startedAt: startedAt.toISOString(),
        endedAt,
        config: publicConfig(config),
        fixtures,
        routes: routeResults,
        apiChecks,
        edgeChecks,
      }),
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(`\nEvidence pack: ${config.evidenceDir}`);
  console.log(summary.markdown);
  if (!summary.ok) process.exitCode = 1;
}

main().catch((error) => {
  console.error('Admin staging smoke failed before evidence could be written:', error);
  process.exitCode = 1;
});
