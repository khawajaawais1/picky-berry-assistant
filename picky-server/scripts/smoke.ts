import { runSmoke } from '../src/smoke/smoke';

// Usage: SMOKE_BASE_URL=https://host/api/v1 SMOKE_EMAIL=... SMOKE_PASSWORD=... npm run smoke
async function main(): Promise<void> {
  const baseUrl = process.env.SMOKE_BASE_URL;
  const email = process.env.SMOKE_EMAIL;
  const password = process.env.SMOKE_PASSWORD;
  if (!baseUrl || !email || !password) {
    throw new Error(
      'SMOKE_BASE_URL, SMOKE_EMAIL and SMOKE_PASSWORD are required.',
    );
  }
  const result = await runSmoke({
    baseUrl,
    email,
    password,
    species: process.env.SMOKE_SPECIES,
    bbox: process.env.SMOKE_BBOX,
  });
  for (const step of result.steps) {
    console.log(
      `${step.status.toUpperCase().padEnd(7)} ${step.name} (${step.detail})`,
    );
  }
  if (!result.ok) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
