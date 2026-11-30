import { chromium } from 'playwright';

const CSP_PATTERN =
  /content security policy|violates the following content security policy|refused to (?:load|execute|connect|apply)/i;
const SESSION_KEY = 'picky.admin.session.v1';
const AUTH_COOKIE_PATTERN = /(?:session|auth|token|jwt|refresh)/i;

export function cspViolations(messages) {
  return messages.filter((message) => CSP_PATTERN.test(message));
}

function protectionHeaders(bypassSecret) {
  const headers = {};
  if (bypassSecret) {
    headers['x-vercel-protection-bypass'] = bypassSecret;
    headers['x-vercel-set-bypass-cookie'] = 'true';
  }
  return headers;
}

function scopedProtectionHeaders(requestUrl, adminOrigin, bypassSecret) {
  if (!bypassSecret || new URL(requestUrl).origin !== adminOrigin) return {};
  return protectionHeaders(bypassSecret);
}

async function createAdminContext(browser, adminUrl, bypassSecret) {
  const context = await browser.newContext();

  // Never put the Vercel bypass credential on the API or third-party requests:
  // an extra request header turns the CORS health fetch into a preflight and
  // would expose the secret outside the protected admin origin.
  if (bypassSecret) {
    const adminOrigin = new URL(adminUrl).origin;
    await context.route('**/*', (route) => {
      const request = route.request();
      const headers = scopedProtectionHeaders(request.url(), adminOrigin, bypassSecret);
      return route.continue(
        Object.keys(headers).length > 0
          ? { headers: { ...request.headers(), ...headers } }
          : undefined,
      );
    });
  }

  return context;
}

async function readAdminSession(page) {
  return page.evaluate((key) => {
    let session = null;
    try {
      session = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    } catch {
      session = null;
    }
    const user = session && typeof session.user === 'object' ? session.user : {};
    return {
      hasSession: session !== null,
      role: typeof user.role === 'string' ? user.role : null,
      email: typeof user.email === 'string' ? user.email : null,
      localStorageHasSession: localStorage.getItem(key) !== null,
      accessToken: typeof session?.access_token === 'string' ? session.access_token : null,
      refreshToken: typeof session?.refresh_token === 'string' ? session.refresh_token : null,
    };
  }, SESSION_KEY);
}

function assertSession(session, credentials, when) {
  if (!session.hasSession) {
    throw new Error(`The admin session was not stored in sessionStorage after ${when}.`);
  }
  if (session.role !== 'admin') {
    throw new Error(`The admin session has role ${session.role ?? 'missing'} after ${when}.`);
  }
  if (session.email?.toLowerCase() !== credentials.email.toLowerCase()) {
    throw new Error(`The admin session belongs to the wrong account after ${when}.`);
  }
  if (session.localStorageHasSession) {
    throw new Error(`The admin session was also persisted in localStorage after ${when}.`);
  }
}

async function assertNoAuthCookies(context, session, when) {
  const cookies = await context.cookies();
  const authCookies = cookies.filter((cookie) => {
    // Vercel Deployment Protection's bypass cookie is not the admin session.
    if (cookie.name.startsWith('_vercel')) return false;
    return (
      AUTH_COOKIE_PATTERN.test(cookie.name) ||
      Boolean(
        (session.accessToken && cookie.value.includes(session.accessToken)) ||
          (session.refreshToken && cookie.value.includes(session.refreshToken)),
      )
    );
  });
  if (authCookies.length > 0) {
    throw new Error(
      `Admin auth material was persisted in cookies after ${when}: ${authCookies
        .map((cookie) => cookie.name)
        .join(', ')}.`,
    );
  }
}

export async function assertBrowserSignIn({ adminUrl, apiHealthUrl, bypassSecret = null }) {
  const browser = await chromium.launch();
  try {
    const context = await createAdminContext(browser, adminUrl, bypassSecret);
    const page = await context.newPage();
    const consoleErrors = [];
    const pageErrors = [];

    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => pageErrors.push(error.message));

    try {
      await page.goto(`${adminUrl}/sign-in`, { waitUntil: 'networkidle', timeout: 30_000 });
    } catch (error) {
      throw new Error(
        `Browser could not open the admin sign-in page: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    await page.getByRole('heading', { name: 'Sign in' }).waitFor({ timeout: 10_000 });
    await page.locator('#email').waitFor({ state: 'visible', timeout: 5_000 });
    await page.locator('#password').waitFor({ state: 'visible', timeout: 5_000 });

    const health = await page.evaluate(async (url) => {
      try {
        const response = await fetch(url, { headers: { Accept: 'application/json' } });
        return { ok: response.ok, status: response.status, type: response.type };
      } catch (error) {
        return { error: error instanceof Error ? error.message : String(error) };
      }
    }, apiHealthUrl);

    const csp = cspViolations(consoleErrors);
    if (csp.length > 0) {
      throw new Error(`CSP violation on the sign-in page: ${csp[0]}`);
    }
    if (pageErrors.length > 0) {
      throw new Error(`Page error on the sign-in page: ${pageErrors[0]}`);
    }
    if (health.error) {
      throw new Error(`API health request from the admin page failed: ${health.error}`);
    }
    if (!health.ok || health.status !== 200) {
      throw new Error(`API health request from the admin page returned HTTP ${health.status}.`);
    }
    if (health.type === 'opaque') {
      throw new Error('The API health answer was opaque, so the console origin was not accepted.');
    }

    return `sign-in form rendered; API health ${health.status}; no CSP violations`;
  } finally {
    await browser.close();
  }
}

export async function assertAuthenticatedAdmin({
  adminUrl,
  credentials,
  protectedPath = '/operations',
  protectedHeading = 'Operations',
  bypassSecret = null,
}) {
  if (!credentials?.email?.trim() || !credentials?.password) {
    throw new Error('ADMIN_TEST_EMAIL and ADMIN_TEST_PASSWORD are required for the admin browser smoke.');
  }

  const browser = await chromium.launch();
  try {
    const context = await createAdminContext(browser, adminUrl, bypassSecret);
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    try {
      await page.goto(`${adminUrl}/sign-in`, { waitUntil: 'networkidle', timeout: 30_000 });
    } catch (error) {
      throw new Error(
        `Browser could not open the admin sign-in page: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    await page.getByRole('heading', { name: 'Sign in' }).waitFor({ timeout: 10_000 });
    await page.locator('#email').fill(credentials.email);
    await page.locator('#password').fill(credentials.password);
    await page.getByRole('button', { name: 'Sign in' }).click();

    try {
      await page.waitForURL((url) => url.pathname !== '/sign-in', { timeout: 30_000 });
    } catch {
      const alert = await page
        .getByRole('alert')
        .first()
        .textContent()
        .catch(() => null);
      throw new Error(`Admin login did not complete${alert ? `: ${alert}` : '.'}`);
    }

    const afterLogin = await readAdminSession(page);
    assertSession(afterLogin, credentials, 'login');
    await assertNoAuthCookies(context, afterLogin, 'login');

    await page.goto(`${adminUrl}${protectedPath}`, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    });
    await page.getByRole('heading', { name: protectedHeading }).waitFor({ timeout: 15_000 });
    const afterRoute = await readAdminSession(page);
    assertSession(afterRoute, credentials, `opening ${protectedPath}`);

    await page.reload({ waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.getByRole('heading', { name: protectedHeading }).waitFor({ timeout: 15_000 });
    const afterReload = await readAdminSession(page);
    assertSession(afterReload, credentials, 'reload');
    await assertNoAuthCookies(context, afterReload, 'reload');

    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.waitForURL((url) => url.pathname === '/sign-in', { timeout: 10_000 });
    await page.getByRole('heading', { name: 'Sign in' }).waitFor({ timeout: 10_000 });
    const afterLogout = await readAdminSession(page);
    if (afterLogout.hasSession) {
      throw new Error('Logout left the admin session in sessionStorage.');
    }
    if (afterLogout.localStorageHasSession) {
      throw new Error('Logout left the admin session in localStorage.');
    }
    await assertNoAuthCookies(context, afterReload, 'logout');

    if (pageErrors.length > 0) {
      throw new Error(`Page error during the authenticated smoke: ${pageErrors[0]}`);
    }

    return `login; sessionStorage restored after reload; ${protectedPath} displayed; logout cleared the session; no auth cookies`;
  } finally {
    await browser.close();
  }
}
