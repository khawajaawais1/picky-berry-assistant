export interface SmokeOptions {
  baseUrl: string;
  email: string;
  password: string;
  species?: string;
  bbox?: string;
  timeoutMs?: number;
}

export interface SmokeStep {
  name: string;
  status: 'pass' | 'fail' | 'skipped';
  detail: string;
}

export interface SmokeResult {
  ok: boolean;
  steps: SmokeStep[];
}

// Pilot area around Jyväskylä; override with SMOKE_BBOX.
const DEFAULT_BBOX = '25.2,62.0,26.3,62.5';

async function attempt(
  name: string,
  run: () => Promise<Response>,
  expected = 200,
): Promise<{ step: SmokeStep; response: Response | null }> {
  try {
    const response = await run();
    const status = response.status === expected ? 'pass' : 'fail';
    return {
      step: { name, status, detail: `HTTP ${response.status}` },
      response,
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { step: { name, status: 'fail', detail }, response: null };
  }
}

export async function runSmoke(options: SmokeOptions): Promise<SmokeResult> {
  const base = options.baseUrl.replace(/\/+$/, '');
  const signal = () => AbortSignal.timeout(options.timeoutMs ?? 10_000);
  const steps: SmokeStep[] = [];

  steps.push(
    (
      await attempt('health', () =>
        fetch(`${base}/health`, { signal: signal() }),
      )
    ).step,
  );

  const login = await attempt('login', () =>
    fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: options.email,
        password: options.password,
      }),
      signal: signal(),
    }),
  );
  steps.push(login.step);

  let token: string | null = null;
  if (login.step.status === 'pass' && login.response) {
    const body = (await login.response.json().catch(() => null)) as {
      access_token?: string;
    } | null;
    token = body?.access_token ?? null;
    if (!token) {
      login.step.status = 'fail';
      login.step.detail = 'no access_token in response';
    }
  }

  if (!token) {
    steps.push(
      { name: 'zones', status: 'skipped', detail: 'login failed' },
      { name: 'my analytics', status: 'skipped', detail: 'login failed' },
    );
  } else {
    const headers = { authorization: `Bearer ${token}` };
    const query = new URLSearchParams({
      bbox: options.bbox ?? DEFAULT_BBOX,
      species: options.species ?? 'bilberry',
    });
    steps.push(
      (
        await attempt('zones', () =>
          fetch(`${base}/zones?${query}`, { headers, signal: signal() }),
        )
      ).step,
      (
        await attempt('my analytics', () =>
          fetch(`${base}/me/analytics`, { headers, signal: signal() }),
        )
      ).step,
    );
  }

  return { ok: steps.every((step) => step.status === 'pass'), steps };
}
