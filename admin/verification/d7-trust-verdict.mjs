#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { publicConfig, resolveConfig } from './lib/config.mjs';
import { buildSummary, redact } from './lib/evidence.mjs';

/**
 * D7 (feature 6.5) end-to-end check against a running admin API and built console.
 *
 * Proves the two staging rows the admin kit deferred:
 *  1. the trust editor sets trust with a reason, audits before/after and queues scoring;
 *  2. confirm raises and reject lowers the reporter's trust by the fixed deltas, reject hides
 *     the report, and a report is judged once;
 *  3. the recompute job a real verdict enqueues is drained by the worker and the persisted
 *     zone score moves with the new trust weight (real ML scoring service or its built-in
 *     scoring client, never a rewritten score).
 *
 * It is a write check by design: every action goes through the admin API and is then read
 * back from the API and the console. Run it after `npm run seed:admin-verification`; the
 * fixture loader resets the reports and is idempotent, so re-runs start clean.
 */

const SESSION_KEY = 'picky.admin.session.v1';
const TRUST_REASON = 'D7 verification: manual trust restored after review.';
const UI_TRUST_REASON = 'D7 verification: console trust edit after review.';
const CONFIRM_REASON = 'D7 verification: report matches the photo evidence.';
const REJECT_REASON = 'D7 verification: report contradicts the visit evidence.';
const RESTORE_REASON = 'D7 verification: restored after the verdict was recorded.';

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function closeTo(actual, expected) {
  return typeof actual === 'number' && Math.abs(actual - expected) < 1e-6;
}

function roundedTrust(value) {
  return Math.round(Math.min(1, Math.max(0, value)) * 1000) / 1000;
}

async function requestJson(
  apiUrl,
  pathname,
  { method = 'GET', token, body, requestId, headers: extraHeaders } = {},
) {
  const headers = { Accept: 'application/json', ...(extraHeaders ?? {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (requestId) headers['x-request-id'] = requestId;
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
  return { status: response.status, ok: response.ok, body: parsed };
}

async function login(apiUrl, email, password) {
  const result = await requestJson(apiUrl, '/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  requireValue(
    result.ok,
    `Login as ${email} failed with HTTP ${result.status}: ${result.body?.error?.message ?? 'no message'}`,
  );
  requireValue(result.body?.access_token, `Login as ${email} returned no access token.`);
  return {
    access_token: result.body.access_token,
    refresh_token: result.body.refresh_token,
    expires_at: Date.now() + Number(result.body.expires_in ?? 900) * 1000,
    user: result.body.user,
  };
}

async function runCheck(checks, name, run) {
  try {
    const detail = await run();
    checks.push({ name, status: 'pass', detail });
    console.log(`check PASS ${name} — ${detail}`);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    checks.push({ name, status: 'fail', detail });
    console.error(`check FAIL ${name} — ${detail}`);
  }
}

async function screenshot(page, evidenceDir, name) {
  try {
    await mkdir(path.join(evidenceDir, 'screenshots'), { recursive: true });
    const relative = path.posix.join('screenshots', name);
    await page.screenshot({ path: path.join(evidenceDir, relative), fullPage: true });
    return relative;
  } catch {
    return null;
  }
}

async function main() {
  const startedAt = new Date();
  const config = resolveConfig(process.env, { startedAt });
  const fixtures = JSON.parse(await readFile(config.fixturesPath, 'utf8'));
  const pickerId = fixtures.users.picker_id;
  const pickerEmail = fixtures.users.picker_email;
  const zoneId = fixtures.zone.id;
  const confirmReport = fixtures.d7?.confirm_report_id;
  const rejectReport = fixtures.d7?.reject_report_id;
  const uiReport = fixtures.d7?.ui_report_id;
  const scoreReport = fixtures.d7?.score_report_id;
  requireValue(
    confirmReport && rejectReport && uiReport && scoreReport,
    'The fixture manifest has no d7 reports. Re-run npm run seed:admin-verification.',
  );
  const jobsToken = process.env.VERIFY_JOBS_TOKEN?.trim();
  requireValue(
    jobsToken,
    'VERIFY_JOBS_TOKEN is required for the D7 score drain. Start the API with the same JOBS_RUN_TOKEN.',
  );
  const runId = `d7-${startedAt.getTime()}`;

  await mkdir(config.evidenceDir, { recursive: true });

  const adminSession = await login(
    config.apiUrl,
    config.credentials.admin.email,
    config.credentials.admin.password,
  );
  requireValue(
    adminSession.user.role === 'admin',
    `Expected an admin session, got ${adminSession.user.role}.`,
  );
  const pickerSession = await login(
    config.apiUrl,
    config.credentials.picker.email,
    config.credentials.picker.password,
  );

  const apiChecks = [];
  const edgeChecks = [];
  const state = {};

  const readTrust = async () => {
    const result = await requestJson(config.apiUrl, `/admin/users/${pickerId}`, {
      token: adminSession.access_token,
    });
    requireValue(result.status === 200, `account detail returned ${result.status}`);
    return result.body.trust;
  };

  const readCrowberryScore = async () => {
    const result = await requestJson(config.apiUrl, `/admin/zones/${zoneId}`, {
      token: adminSession.access_token,
    });
    requireValue(result.status === 200, `zone detail returned ${result.status}`);
    const score = (result.body?.scores ?? []).find(
      (item) => item.species === 'crowberry',
    );
    requireValue(score, 'zone detail did not return a crowberry score');
    return score;
  };

  const drainJobs = async () => {
    const result = await requestJson(config.apiUrl, '/internal/jobs/run', {
      method: 'POST',
      headers: { 'x-jobs-token': jobsToken },
    });
    requireValue(result.ok, `job run returned ${result.status}`);
    return result.body;
  };

  await runCheck(apiChecks, 'trust editor: sets trust and audits before/after', async () => {
    const baseline = await readTrust();
    const target = closeTo(baseline, 0.6) ? 0.65 : 0.6;
    const requestId = `${runId}-trust-edit`;
    const applied = await requestJson(
      config.apiUrl,
      `/admin/users/${pickerId}/trust`,
      {
        method: 'PATCH',
        token: adminSession.access_token,
        requestId,
        body: { trust: target, reason: TRUST_REASON },
      },
    );
    requireValue(applied.status === 200, `trust edit returned ${applied.status}`);
    requireValue(closeTo(applied.body?.trust, target), `trust was ${applied.body?.trust}`);
    requireValue(
      closeTo(applied.body?.previous_trust, baseline),
      `previous_trust was ${applied.body?.previous_trust}, expected ${baseline}`,
    );
    requireValue(
      Number(applied.body?.recompute_jobs) >= 1,
      `recompute_jobs was ${applied.body?.recompute_jobs}`,
    );
    requireValue(closeTo(await readTrust(), target), 'account detail did not read back the new trust');

    const audit = await requestJson(
      config.apiUrl,
      `/admin/audit?action=user.trust&target_type=user&target_id=${pickerId}&page_size=50`,
      { token: adminSession.access_token },
    );
    requireValue(audit.status === 200, `audit returned ${audit.status}`);
    const entry = (audit.body?.entries ?? []).find((item) => item.request_id === requestId);
    requireValue(entry, `audit entry ${requestId} was not recorded`);
    requireValue(entry.outcome === 'success', `audit outcome was ${entry.outcome}`);
    requireValue(entry.reason === TRUST_REASON, `audit reason was ${entry.reason}`);
    requireValue(
      closeTo(entry.before_data?.trust, baseline),
      `audit before was ${JSON.stringify(entry.before_data)}`,
    );
    requireValue(
      closeTo(entry.after_data?.trust, target),
      `audit after was ${JSON.stringify(entry.after_data)}`,
    );
    requireValue(
      entry.actor_email === config.credentials.admin.email,
      `audit actor was ${entry.actor_email}`,
    );

    const jobs = await requestJson(
      config.apiUrl,
      '/admin/jobs?type=recompute_zone_score&page_size=100',
      { token: adminSession.access_token },
    );
    requireValue(jobs.status === 200, `jobs returned ${jobs.status}`);
    requireValue(
      (jobs.body?.jobs ?? []).some(
        (job) => job.payload?.zone_id === zoneId && job.payload?.species === 'bilberry',
      ),
      'no queued recompute_zone_score job for the fixture zone and bilberry',
    );
    state.trust = target;
    return `${baseline} → ${target}, audited as ${requestId}, recompute queued`;
  });

  await runCheck(apiChecks, 'trust editor: refuses invalid values and short reasons', async () => {
    const before = await readTrust();
    const tooHigh = await requestJson(
      config.apiUrl,
      `/admin/users/${pickerId}/trust`,
      {
        method: 'PATCH',
        token: adminSession.access_token,
        body: { trust: 1.5, reason: 'D7 verification: out of range value.' },
      },
    );
    const shortReason = await requestJson(
      config.apiUrl,
      `/admin/users/${pickerId}/trust`,
      {
        method: 'PATCH',
        token: adminSession.access_token,
        body: { trust: 0.5, reason: 'too short' },
      },
    );
    requireValue(
      tooHigh.status >= 400 && tooHigh.status < 500,
      `out-of-range trust returned ${tooHigh.status}`,
    );
    requireValue(
      shortReason.status >= 400 && shortReason.status < 500,
      `short reason returned ${shortReason.status}`,
    );
    requireValue(closeTo(await readTrust(), before), 'a refused edit changed the stored trust');
    return `1.5 → ${tooHigh.status} · short reason → ${shortReason.status} · trust unchanged`;
  });

  await runCheck(apiChecks, 'verdict confirm: raises trust and is single-use', async () => {
    const before = state.trust;
    const requestId = `${runId}-confirm`;
    const verdict = await requestJson(
      config.apiUrl,
      `/admin/reports/${confirmReport}/verdict`,
      {
        method: 'POST',
        token: adminSession.access_token,
        requestId,
        body: { verdict: 'confirm', reason: CONFIRM_REASON },
      },
    );
    requireValue(verdict.status === 200, `confirm returned ${verdict.status}`);
    requireValue(closeTo(verdict.body?.trust_before, before), `trust_before was ${verdict.body?.trust_before}`);
    const expected = roundedTrust(before + 0.05);
    requireValue(closeTo(verdict.body?.trust_after, expected), `trust_after was ${verdict.body?.trust_after}`);
    requireValue(verdict.body?.hidden === false, 'confirm hid the report');
    requireValue(verdict.body?.admin_hidden === false, 'confirm set admin_hidden');
    requireValue(typeof verdict.body?.job_id === 'number', 'confirm queued no job');
    requireValue(closeTo(await readTrust(), expected), 'account detail did not read back the raised trust');

    const again = await requestJson(
      config.apiUrl,
      `/admin/reports/${confirmReport}/verdict`,
      {
        method: 'POST',
        token: adminSession.access_token,
        body: { verdict: 'confirm', reason: 'D7 verification: second confirm attempt.' },
      },
    );
    requireValue(again.status === 409, `second confirm returned ${again.status}`);
    requireValue(
      again.body?.error?.code === 'REPORT_ALREADY_JUDGED',
      `second confirm code was ${again.body?.error?.code}`,
    );
    requireValue(closeTo(await readTrust(), expected), 'a refused verdict moved trust');

    const audit = await requestJson(
      config.apiUrl,
      `/admin/audit?action=report.verdict&target_type=report&target_id=${confirmReport}&page_size=50`,
      { token: adminSession.access_token },
    );
    requireValue(audit.status === 200, `verdict audit returned ${audit.status}`);
    const entry = (audit.body?.entries ?? []).find((item) => item.request_id === requestId);
    requireValue(entry, `verdict audit entry ${requestId} was not recorded`);
    requireValue(entry.detail?.verdict === 'confirm', `audit verdict was ${entry.detail?.verdict}`);
    requireValue(closeTo(entry.before_data?.trust, before), 'verdict audit before trust is wrong');
    requireValue(closeTo(entry.after_data?.trust, expected), 'verdict audit after trust is wrong');
    state.trust = expected;
    return `${before} → ${expected} · second confirm 409 REPORT_ALREADY_JUDGED`;
  });

  await runCheck(apiChecks, 'verdict reject: lowers trust, hides the report and is single-use', async () => {
    const before = state.trust;
    const requestId = `${runId}-reject`;
    const verdict = await requestJson(
      config.apiUrl,
      `/admin/reports/${rejectReport}/verdict`,
      {
        method: 'POST',
        token: adminSession.access_token,
        requestId,
        body: { verdict: 'reject', reason: REJECT_REASON },
      },
    );
    requireValue(verdict.status === 200, `reject returned ${verdict.status}`);
    const expected = roundedTrust(before - 0.1);
    requireValue(closeTo(verdict.body?.trust_before, before), `trust_before was ${verdict.body?.trust_before}`);
    requireValue(closeTo(verdict.body?.trust_after, expected), `trust_after was ${verdict.body?.trust_after}`);
    requireValue(verdict.body?.hidden === true, 'reject left the report visible');
    requireValue(verdict.body?.admin_hidden === true, 'reject left admin_hidden unset');
    requireValue(
      (verdict.body?.flags ?? []).includes('admin_hidden'),
      `reject flags were ${JSON.stringify(verdict.body?.flags)}`,
    );
    requireValue(closeTo(await readTrust(), expected), 'account detail did not read back the lowered trust');

    const adminRead = await requestJson(
      config.apiUrl,
      `/admin/reports?report_id=${rejectReport}&page_size=10`,
      { token: adminSession.access_token },
    );
    requireValue(adminRead.status === 200, `admin report read returned ${adminRead.status}`);
    const report = (adminRead.body?.reports ?? [])[0];
    requireValue(report?.hidden === true, 'admin read did not mark the rejected report hidden');

    const publicRead = await requestJson(
      config.apiUrl,
      `/zones/${zoneId}/reports?species=bilberry`,
      { token: pickerSession.access_token },
    );
    requireValue(publicRead.status === 200, `zone reports returned ${publicRead.status}`);
    const publicIds = (publicRead.body?.reports ?? []).map((item) => item.id);
    requireValue(
      !publicIds.includes(rejectReport),
      'the rejected report still appeared in public zone reads',
    );
    requireValue(
      publicIds.includes(confirmReport),
      'the unjudged control report disappeared from public zone reads',
    );

    const again = await requestJson(
      config.apiUrl,
      `/admin/reports/${rejectReport}/verdict`,
      {
        method: 'POST',
        token: adminSession.access_token,
        body: { verdict: 'reject', reason: 'D7 verification: second reject attempt.' },
      },
    );
    requireValue(again.status === 409, `second reject returned ${again.status}`);
    requireValue(
      again.body?.error?.code === 'REPORT_ALREADY_JUDGED',
      `second reject code was ${again.body?.error?.code}`,
    );

    const restored = await requestJson(
      config.apiUrl,
      `/admin/reports/${rejectReport}/verdict`,
      {
        method: 'POST',
        token: adminSession.access_token,
        body: { verdict: 'restore', reason: RESTORE_REASON },
      },
    );
    requireValue(restored.status === 200, `restore returned ${restored.status}`);
    requireValue(restored.body?.hidden === false, 'restore left the report hidden');
    requireValue(closeTo(await readTrust(), expected), 'restore changed trust again');
    state.trust = expected;
    state.rejectedReportRestored = true;
    return `${before} → ${expected} · hidden then restored · second reject 409`;
  });

  await runCheck(apiChecks, 'verdict confirm: requires a reason of at least 10 characters', async () => {
    const refused = await requestJson(
      config.apiUrl,
      `/admin/reports/${uiReport}/verdict`,
      {
        method: 'POST',
        token: adminSession.access_token,
        body: { verdict: 'confirm', reason: 'short' },
      },
    );
    requireValue(
      refused.status >= 400 && refused.status < 500,
      `short verdict reason returned ${refused.status}`,
    );
    requireValue(
      refused.body?.error?.code !== 'REPORT_ALREADY_JUDGED',
      'the UI control report was already judged before the console run',
    );
    return `short reason → ${refused.status} · report left unjudged for the console check`;
  });

  const browser = await chromium.launch({ headless: !config.headed });
  const adminContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await adminContext.addInitScript(
    ({ key, session }) => {
      window.sessionStorage.setItem(key, JSON.stringify(session));
    },
    { key: SESSION_KEY, session: adminSession },
  );

  let trustPage = null;
  let moderationPage = null;
  let auditPage = null;
  let scorePage = null;

  try {
    await runCheck(edgeChecks, 'console: trust editor sets trust and shows the audit trail', async () => {
      const page = await adminContext.newPage();
      trustPage = page;
      await page.goto(`${config.adminUrl}/users/${pickerId}`, {
        waitUntil: 'domcontentloaded',
        timeout: config.timeoutMs,
      });
      await page
        .getByRole('heading', { level: 1, name: pickerEmail })
        .waitFor({ state: 'visible', timeout: config.timeoutMs });
      const beforeUi = state.trust;
      await page.getByRole('button', { name: 'Set trust' }).click();
      const dialog = page.getByRole('dialog', { name: 'Set trust' });
      await dialog.getByLabel('New trust (0 to 1)').fill('0.7');
      await dialog.getByLabel('Why is this trust changing?').fill(UI_TRUST_REASON);
      await dialog.getByRole('button', { name: 'Set trust' }).click();
      await page
        .getByText('Trust set to 0.70', { exact: false })
        .first()
        .waitFor({ state: 'visible', timeout: 10_000 });
      await dialog.waitFor({ state: 'hidden', timeout: config.timeoutMs });
      await page
        .locator('.account-facts')
        .getByText('0.70', { exact: true })
        .first()
        .waitFor({ state: 'visible', timeout: config.timeoutMs });
      await page
        .getByText(UI_TRUST_REASON, { exact: false })
        .first()
        .waitFor({ state: 'visible', timeout: config.timeoutMs });
      await screenshot(page, config.evidenceDir, 'd7-01-trust-editor.png');

      const trust = await readTrust();
      requireValue(closeTo(trust, 0.7), `console trust edit stored ${trust}`);
      const audit = await requestJson(
        config.apiUrl,
        `/admin/audit?action=user.trust&target_type=user&target_id=${pickerId}&page_size=50`,
        { token: adminSession.access_token },
      );
      requireValue(audit.status === 200, `audit returned ${audit.status}`);
      const entry = (audit.body?.entries ?? []).find((item) => item.reason === UI_TRUST_REASON);
      requireValue(entry, 'the console trust edit was not audited');
      requireValue(
        closeTo(entry.before_data?.trust, beforeUi),
        `console audit before was ${JSON.stringify(entry.before_data)}`,
      );
      requireValue(closeTo(entry.after_data?.trust, 0.7), 'console audit after trust is wrong');
      state.trust = 0.7;
      state.uiTrustBefore = beforeUi;
      return `console set trust to 0.70, audited before/after and shown in the account trail`;
    });

    await runCheck(edgeChecks, 'console: confirm verdict raises trust and moves the report once', async () => {
      const page = await adminContext.newPage();
      moderationPage = page;
      await page.goto(
        `${config.adminUrl}/moderation?zone_id=${encodeURIComponent(zoneId)}&visibility=visible`,
        { waitUntil: 'domcontentloaded', timeout: config.timeoutMs },
      );
      await page
        .getByRole('heading', { level: 1, name: 'Moderation triage' })
        .waitFor({ state: 'visible', timeout: config.timeoutMs });
      await page
        .getByRole('button', { name: `Open report ${uiReport}` })
        .click();
      const drawer = page.getByRole('dialog', { name: 'Report detail' });
      await drawer.waitFor({ state: 'visible', timeout: config.timeoutMs });
      await drawer.getByRole('button', { name: 'Confirm report' }).click();
      const dialog = page.getByRole('dialog', { name: 'Confirm report' });
      await dialog.getByLabel('Why is this report accurate?').fill(CONFIRM_REASON);
      await dialog.getByRole('button', { name: 'Confirm report' }).click();
      await page
        .getByText('Report confirmed. Reporter trust is now 0.75.', { exact: false })
        .first()
        .waitFor({ state: 'visible', timeout: 10_000 });
      await drawer.waitFor({ state: 'hidden', timeout: config.timeoutMs });
      await screenshot(page, config.evidenceDir, 'd7-02-confirm-verdict.png');

      const trust = await readTrust();
      requireValue(closeTo(trust, 0.75), `console confirm stored trust ${trust}`);
      state.trust = 0.75;
      return 'console confirmed the report and showed reporter trust 0.75';
    });

    await runCheck(edgeChecks, 'console: audit log shows the trust edit before and after', async () => {
      const page = await adminContext.newPage();
      auditPage = page;
      await page.goto(
        `${config.adminUrl}/audit?target_type=user&target_id=${encodeURIComponent(pickerId)}`,
        { waitUntil: 'domcontentloaded', timeout: config.timeoutMs },
      );
      await page
        .getByRole('heading', { level: 1, name: 'Audit log' })
        .waitFor({ state: 'visible', timeout: config.timeoutMs });
      const row = page.locator('tbody tr', { hasText: UI_TRUST_REASON }).first();
      await row.waitFor({ state: 'visible', timeout: config.timeoutMs });
      await row.getByRole('button', { name: /Inspect audit entry/ }).click();
      const drawer = page.getByRole('dialog', { name: /^Audit entry/ });
      await drawer.waitFor({ state: 'visible', timeout: config.timeoutMs });
      const text = await drawer.innerText();
      const labelled = text.toLowerCase();
      requireValue(
        labelled.includes('before') && labelled.includes('after'),
        'audit drawer showed no diff',
      );
      requireValue(
        new RegExp(`"trust":\\s*${String(state.uiTrustBefore)}`).test(text),
        `audit drawer did not show the before trust ${state.uiTrustBefore}`,
      );
      requireValue(
        /"trust":\s*0\.7\b/.test(text),
        'audit drawer did not show the after trust 0.7',
      );
      requireValue(text.includes(UI_TRUST_REASON), 'audit drawer lost the reason');
      await screenshot(page, config.evidenceDir, 'd7-03-audit-before-after.png');
      return `audit drawer showed trust ${state.uiTrustBefore} → 0.7 with the recorded reason`;
    });

    await runCheck(
      apiChecks,
      'score recompute: a drained verdict job applies the new trust weight',
      async () => {
        const mlHealth = await requestJson(
          config.apiUrl,
          '/admin/ml/health',
          { token: adminSession.access_token },
        );
        requireValue(mlHealth.status === 200, `ML health returned ${mlHealth.status}`);
        const mlText = JSON.stringify(mlHealth.body ?? {});
        requireValue(
          !/mock/i.test(mlText),
          `D7 needs the real ML scoring service, but health reports: ${mlText}`,
        );

        const zero = await requestJson(
          config.apiUrl,
          `/admin/users/${pickerId}/trust`,
          {
            method: 'PATCH',
            token: adminSession.access_token,
            requestId: `${runId}-score-zero`,
            body: {
              trust: 0,
              reason: 'D7 verification: zero trust baseline for the score drain.',
            },
          },
        );
        requireValue(zero.status === 200, `zero-trust edit returned ${zero.status}`);
        requireValue(closeTo(zero.body?.trust, 0), `trust was ${zero.body?.trust}`);

        let drained = await drainJobs();
        requireValue(
          Number(drained?.remaining) === 0,
          `queue still has ${drained?.remaining} due jobs after the first drain`,
        );
        // Crowberry has only this picker's reports, so trust 0 leaves the seeded baseline
        // untouched and the verdict's trust change is the only variable in the comparison.
        const before = await readCrowberryScore();
        requireValue(
          Number(before.score) === 40,
          `crowberry baseline score was ${before.score}, expected 40`,
        );
        requireValue(
          Number(before.s_model) === 40,
          `crowberry s_model was ${before.s_model}, expected 40`,
        );
        const weightBefore = Number(
          before.explanation?.inputs?.evidence_weight ?? -1,
        );
        const usedBefore = Number(before.explanation?.inputs?.reports_used ?? -1);
        requireValue(
          weightBefore === 0 && usedBefore === 0,
          `zero trust still counted evidence (weight ${weightBefore}, reports ${usedBefore})`,
        );

        const requestId = `${runId}-score-verdict`;
        const verdict = await requestJson(
          config.apiUrl,
          `/admin/reports/${scoreReport}/verdict`,
          {
            method: 'POST',
            token: adminSession.access_token,
            requestId,
            body: {
              verdict: 'confirm',
              reason: 'D7 verification: verdict for the score drain check.',
            },
          },
        );
        requireValue(verdict.status === 200, `score verdict returned ${verdict.status}`);
        requireValue(
          closeTo(verdict.body?.trust_after, 0.05),
          `score verdict trust_after was ${verdict.body?.trust_after}`,
        );
        const jobId = verdict.body?.job_id;
        requireValue(typeof jobId === 'number', 'score verdict queued no job');

        drained = await drainJobs();
        requireValue(
          Number(drained?.remaining) === 0,
          `queue still has ${drained?.remaining} due jobs after the verdict drain`,
        );
        const failed = (drained?.errors ?? []).some(
          (error) => String(error.job_id) === String(jobId),
        );
        requireValue(!failed, `recompute job ${jobId} failed: ${JSON.stringify(drained?.errors)}`);

        const jobs = await requestJson(
          config.apiUrl,
          '/admin/jobs?type=recompute_zone_score&page_size=100',
          { token: adminSession.access_token },
        );
        requireValue(jobs.status === 200, `jobs returned ${jobs.status}`);
        const job = (jobs.body?.jobs ?? []).find((item) => item.id === jobId);
        requireValue(job, `recompute job ${jobId} was not listed`);
        requireValue(job.status === 'done', `recompute job ${jobId} was ${job.status}`);
        requireValue(
          job.payload?.zone_id === zoneId && job.payload?.species === 'crowberry',
          `recompute job payload was ${JSON.stringify(job.payload)}`,
        );

        const after = await readCrowberryScore();
        const weightAfter = Number(
          after.explanation?.inputs?.evidence_weight ?? -1,
        );
        const usedAfter = Number(after.explanation?.inputs?.reports_used ?? -1);
        requireValue(
          Number(after.score) > Number(before.score),
          `score did not rise with trust: ${before.score} → ${after.score}`,
        );
        requireValue(
          weightAfter > weightBefore,
          `evidence weight did not rise: ${weightBefore} → ${weightAfter}`,
        );
        requireValue(
          usedAfter > usedBefore,
          `reports used did not rise: ${usedBefore} → ${usedAfter}`,
        );
        requireValue(after.s_reports !== null, 's_reports was null after the drain');
        state.scoreBefore = Number(before.score);
        state.scoreAfter = Number(after.score);
        state.scoreWeightBefore = weightBefore;
        state.scoreWeightAfter = weightAfter;
        return `job #${jobId} done · crowberry ${before.score}→${after.score} · trust 0→0.05 · weight ${weightBefore}→${weightAfter} · reports ${usedBefore}→${usedAfter}`;
      },
    );

    await runCheck(
      edgeChecks,
      'console: zone detail shows the recomputed score',
      async () => {
        const page = await adminContext.newPage();
        scorePage = page;
        await page.goto(`${config.adminUrl}/zones/${zoneId}`, {
          waitUntil: 'domcontentloaded',
          timeout: config.timeoutMs,
        });
        await page
          .getByRole('heading', { level: 1, name: fixtures.zone.name })
          .waitFor({ state: 'visible', timeout: config.timeoutMs });
        const scores = page.getByRole('region', {
          name: 'Current score for each species',
        });
        const row = scores.locator('tbody tr', { hasText: 'crowberry' }).first();
        await row.waitFor({ state: 'visible', timeout: config.timeoutMs });
        const pill = (await row.locator('.score-cell').innerText()).trim();
        requireValue(
          pill === String(state.scoreAfter),
          `console showed crowberry ${pill}, API showed ${state.scoreAfter}`,
        );
        await screenshot(page, config.evidenceDir, 'd7-04-recomputed-score.png');
        return `console shows crowberry ${state.scoreAfter} after the drained verdict job`;
      },
    );
  } finally {
    for (const page of [trustPage, moderationPage, auditPage, scorePage]) {
      if (page) await page.close().catch(() => {});
    }
    await browser.close();
  }

  const endedAt = new Date().toISOString();
  const summary = buildSummary({
    startedAt: startedAt.toISOString(),
    endedAt,
    config: publicConfig(config),
    fixtures,
    routes: [],
    apiChecks,
    edgeChecks,
  });
  await writeFile(path.join(config.evidenceDir, 'summary.md'), summary.markdown, 'utf8');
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
  console.error('D7 trust/verdict verification failed before evidence could be written:', error);
  process.exitCode = 1;
});
