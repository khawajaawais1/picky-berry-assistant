import path from 'node:path';

function required(env, name) {
  const value = typeof env[name] === 'string' ? env[name].trim() : '';
  if (!value) throw new Error(`${name} is required for the staging smoke run.`);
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
  return value.replace(/\/+$/, '');
}

function evidenceTimestamp(date) {
  return date.toISOString().replace(/[:.]/g, '-');
}

export function resolveConfig(
  env = process.env,
  { cwd = process.cwd(), startedAt = new Date(), headed = false } = {},
) {
  const adminUrl = httpUrl(required(env, 'VERIFY_ADMIN_URL'), 'VERIFY_ADMIN_URL');
  const apiUrl = httpUrl(
    env.VERIFY_API_URL?.trim() || `${adminUrl}/api/v1`,
    'VERIFY_API_URL',
  );
  const fixturesPath = path.resolve(cwd, required(env, 'VERIFY_FIXTURES'));
  const evidenceDir = env.VERIFY_EVIDENCE_DIR?.trim()
    ? path.resolve(cwd, env.VERIFY_EVIDENCE_DIR)
    : path.join(
        cwd,
        'verification',
        'evidence',
        'runs',
        evidenceTimestamp(startedAt),
      );

  return {
    adminUrl,
    apiUrl,
    fixturesPath,
    evidenceDir,
    headed: headed || env.VERIFY_HEADED === 'true',
    timeoutMs: Number(env.VERIFY_TIMEOUT_MS ?? 20_000),
    commit: env.VERIFY_COMMIT?.trim() || null,
    credentials: {
      admin: {
        email: required(env, 'VERIFY_ADMIN_EMAIL'),
        password: required(env, 'VERIFY_ADMIN_PASSWORD'),
      },
      picker: {
        email: required(env, 'VERIFY_PICKER_EMAIL'),
        password: required(env, 'VERIFY_PICKER_PASSWORD'),
      },
    },
  };
}

/** Everything safe to print or write to evidence: emails are useful, secrets are not. */
export function publicConfig(config) {
  return {
    adminUrl: config.adminUrl,
    apiUrl: config.apiUrl,
    fixturesPath: config.fixturesPath,
    evidenceDir: config.evidenceDir,
    commit: config.commit,
    accounts: {
      admin: config.credentials.admin.email,
      picker: config.credentials.picker.email,
    },
  };
}
