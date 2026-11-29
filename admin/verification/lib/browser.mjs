import { chromium } from 'playwright';

const CSP_PATTERN =
  /content security policy|violates the following content security policy|refused to (?:load|execute|connect|apply)/i;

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

export async function assertBrowserSignIn({ adminUrl, apiHealthUrl, bypassSecret = null }) {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      extraHTTPHeaders: protectionHeaders(bypassSecret),
    });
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

    const cors = await page.evaluate(async (url) => {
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
    if (cors.error) {
      throw new Error(`CORS request from the admin origin failed: ${cors.error}`);
    }
    if (!cors.ok || cors.status !== 200) {
      throw new Error(`CORS request from the admin origin returned HTTP ${cors.status}.`);
    }
    if (cors.type === 'opaque') {
      throw new Error('The API answer was opaque, so CORS did not accept the admin origin.');
    }

    return `sign-in form rendered; CORS ${cors.status}; no CSP violations`;
  } finally {
    await browser.close();
  }
}
