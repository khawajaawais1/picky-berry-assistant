#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertAdminSurfaceMatchesContract,
  docsUrlForApiBase,
} from './lib/api-surface.mjs';
import { apiBaseFromEnvironment } from './lib/api-url.mjs';

const ADMIN_DIR = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

function contractPathFromEnvironment(env = process.env) {
  const explicit = env.ADMIN_CONTRACT?.trim();
  if (explicit) return path.resolve(ADMIN_DIR, explicit);
  return path.resolve(
    ADMIN_DIR,
    '..',
    'picky-server',
    'docs',
    'openapi',
    'admin.yaml',
  );
}

async function main() {
  const apiBaseUrl = apiBaseFromEnvironment();
  const contractPath = contractPathFromEnvironment();

  try {
    const detail = await assertAdminSurfaceMatchesContract({
      apiBaseUrl,
      contractPath,
    });
    console.log(`PASS admin surface: ${detail}`);
    console.log(`     deployed ${docsUrlForApiBase(apiBaseUrl)}`);
    console.log(`     contract ${contractPath}`);
  } catch (error) {
    console.error(
      `FAIL admin surface: ${error instanceof Error ? error.message : String(error)}`,
    );
    console.error(`     deployed ${docsUrlForApiBase(apiBaseUrl)}`);
    console.error(`     contract ${contractPath}`);
    process.exitCode = 1;
  }
}

await main();
