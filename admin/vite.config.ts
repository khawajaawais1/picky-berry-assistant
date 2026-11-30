import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/**
 * The public API target recorded in version.json and used by local preview builds.
 * On Vercel the browser uses SAME_ORIGIN_API_BASE instead; vercel.json proxies it
 * to this target so the console never makes a cross-origin request.
 */
function resolveApiBase(env: Record<string, string>): string {
  const raw = (env.VITE_API_BASE_URL?.trim() || '/api/v1').replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(raw)) return raw;
  const url = new URL(raw);
  if (!url.pathname || url.pathname === '/') url.pathname = '/api/v1';
  return url.href.replace(/\/+$/, '');
}

const SAME_ORIGIN_API_BASE = '/api/v1';

function assertDeployableApiBase(env: Record<string, string>): void {
  if (!env.VERCEL) return;
  const base = env.VITE_API_BASE_URL?.trim();
  if (!base) {
    throw new Error(
      'VITE_API_BASE_URL is not set. Add it in Vercel → Project → Settings → Environment Variables, e.g. https://api.example.com/api/v1',
    );
  }
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    throw new Error(`VITE_API_BASE_URL is not a valid URL: ${base}`);
  }
  if (url.protocol !== 'https:') {
    throw new Error(`VITE_API_BASE_URL must use https on Vercel: ${base}`);
  }
}

/**
 * Keep the console's provenance tied to the commit that produced the bundle. Vercel
 * and GitHub provide a SHA automatically; local builds fall back to git HEAD.
 */
function resolveBuildSha(env: Record<string, string>): string {
  const explicit =
    env.VITE_BUILD_SHA?.trim() ||
    env.VERCEL_GIT_COMMIT_SHA?.trim() ||
    process.env.GITHUB_SHA?.trim();
  if (explicit) return explicit;
  try {
    const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: process.cwd(),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    try {
      execFileSync('git', ['diff-index', '--quiet', 'HEAD', '--'], {
        cwd: process.cwd(),
        stdio: 'ignore',
      });
      return sha;
    } catch {
      return `${sha}-dirty`;
    }
  } catch {
    return 'unknown';
  }
}

function resolveDeploymentId(env: Record<string, string>): string {
  return env.VERCEL_DEPLOYMENT_ID?.trim() || process.env.VERCEL_DEPLOYMENT_ID?.trim() || '';
}

/**
 * The newest migration this repository ships. The console compares it with the
 * API's /health migration ledger so a database left behind is visible in the UI.
 */
function resolveExpectedMigration(): string {
  const files = readdirSync(new URL('../picky-server/migrations/', import.meta.url))
    .filter((name) => /\.(sql|js|ts)$/i.test(name))
    .sort();
  return files[files.length - 1]?.replace(/\.(sql|js|ts)$/i, '') ?? '';
}

function buildVersionPlugin(
  buildSha: string,
  version: string,
  apiBaseUrl: string,
  deploymentId: string,
): Plugin {
  return {
    name: 'picky-build-version',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: `${JSON.stringify(
          {
            build_sha: buildSha,
            version,
            api_base_url: apiBaseUrl,
            ...(deploymentId ? { deployment_id: deploymentId } : {}),
          },
          null,
          2,
        )}\n`,
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // loadEnv also reads the process environment for these prefixes (Vercel's settings).
  const env = loadEnv(mode, '.', ['VITE_', 'VERCEL']);
  assertDeployableApiBase(env);
  const buildSha = resolveBuildSha(env);
  const publicApiBaseUrl = resolveApiBase(env);
  const browserApiBaseUrl = env.VERCEL
    ? SAME_ORIGIN_API_BASE
    : publicApiBaseUrl;
  const deploymentId = resolveDeploymentId(env);
  const packageVersion = JSON.parse(
    readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
  ).version as string;
  return {
    plugins: [
      react(),
      buildVersionPlugin(
        buildSha,
        packageVersion,
        publicApiBaseUrl,
        deploymentId,
      ),
    ],
    define: {
      __ADMIN_BUILD_SHA__: JSON.stringify(buildSha),
      __ADMIN_API_BASE__: JSON.stringify(browserApiBaseUrl),
      __ADMIN_EXPECTED_MIGRATION__: JSON.stringify(resolveExpectedMigration()),
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://localhost:3000',
          changeOrigin: true,
        },
      },
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
    },
  };
});
