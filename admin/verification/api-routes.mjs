#!/usr/bin/env node
import { apiBaseFromEnvironment } from './lib/api-url.mjs';
import { probeAdminRoutes } from './lib/deploy.mjs';

const apiBaseUrl = apiBaseFromEnvironment();

try {
  const detail = await probeAdminRoutes(apiBaseUrl);
  console.log(`PASS admin routes: ${detail}`);
  console.log(`     API ${apiBaseUrl}`);
} catch (error) {
  console.error(
    `FAIL admin routes: ${error instanceof Error ? error.message : String(error)}`,
  );
  console.error(`     API ${apiBaseUrl}`);
  process.exitCode = 1;
}
