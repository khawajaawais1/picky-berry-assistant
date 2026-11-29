# Admin staging verification kit

Scripted, read-only route smoke for every screen in the operator console, plus deterministic
edge-case fixtures and an evidence pack. It runs against a **built** SPA and a real API; it never
deploys, publishes or changes application data. The only writes are the fixture rows in the
database you point it at and the refresh tokens created by signing in.

This is the operational check E5.10 deferred: every route in `src/App.tsx` (including the
`/reports` redirect and the wildcard route), the server-side authorization matrix, and the
edge cases the panel is supposed to make visible without SQL.

## What it covers

| Piece | Where |
|---|---|
| Fixture loader | `picky-server/scripts/seed-admin-verification.ts` |
| Edge cases | hidden + visible + duplicate reports, a stale score, a failed job, an expired lease, an overdue queued job, a soft-deleted account |
| Route manifest | `verification/lib/routes.mjs` (sign-in, overview, operations, map, zones, zone detail, queue, moderation, reports redirect, accounts, account detail, analytics, feature lab, audit, not found) |
| Smoke runner | `verification/smoke.mjs` (Playwright; screenshots, console/page errors, failed API calls) |
| Evidence pack | `verification/evidence/runs/<timestamp>/` (`summary.md`, `results.json`, `fixtures.json`, `screenshots/`) |
| Kit tests | `verification/tests/*.test.mjs`, run by `npm run verify:test` |

The fixture loader is idempotent: every run replaces the same five report rows, three score rows
and three job rows, and upserts one verification zone and one soft-deleted account. It creates no
passwords and never runs in production. Seed the real admin and picker accounts separately.

## Local run

Start the local database (the repository's dev compose uses PostGIS + h3):

```bash
docker compose -f docker-compose.dev.yml up -d db
```

Create a dedicated verification database so the kit never touches your development data. From the
repository root, with `POSTGRES_USER` / `POSTGRES_PASSWORD` loaded from `.env`:

```bash
docker exec -e PGPASSWORD="$POSTGRES_PASSWORD" picky-db \
  psql -U "$POSTGRES_USER" -d postgres \
  -c "DROP DATABASE IF EXISTS picky_verify;" -c "CREATE DATABASE picky_verify;"

docker exec -e PGPASSWORD="$POSTGRES_PASSWORD" picky-db \
  psql -U "$POSTGRES_USER" -d picky_verify \
  -c "CREATE EXTENSION IF NOT EXISTS postgis; CREATE EXTENSION IF NOT EXISTS pgcrypto; \
      CREATE EXTENSION IF NOT EXISTS h3; CREATE EXTENSION IF NOT EXISTS h3_postgis CASCADE;"

docker exec -i -e PGPASSWORD="$POSTGRES_PASSWORD" picky-db \
  psql -U "$POSTGRES_USER" -d picky_verify -v ON_ERROR_STOP=1 \
  < data/sql/001_data_tables.sql
```

Apply the API migrations and seed the two real accounts, then load the fixtures:

```bash
cd picky-server
export DATABASE_URL="postgresql://$POSTGRES_USER:$POSTGRES_PASSWORD@localhost:5432/picky_verify"
npx node-pg-migrate up --migrations-dir migrations --envPath /dev/null
DATABASE_URL="$DATABASE_URL" DB_SSL=disable npm run seed:users
DATABASE_URL="$DATABASE_URL" DB_SSL=disable VERIFY_PICKER_EMAIL=picker@example.com \
  npm run seed:admin-verification -- --out ../admin/verification/.local/fixtures.json
```

Start the API against that database (keep it running in another terminal):

```bash
npm run build
PORT=3100 DB_SSL=disable DEV_AUTH_BYPASS=false \
DATABASE_URL="$DATABASE_URL" \
CORS_ORIGINS=http://127.0.0.1:4173 \
npm run start:prod
```

Build and serve the SPA against the same API:

```bash
cd ../admin
VITE_API_BASE_URL=http://127.0.0.1:3100/api/v1 npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

The prefix is required: `.env.production` points a plain `npm run build` at the deployed API, so
the local preview would fail CORS. Rebuild with the local origin after any plain build.

Run the smoke with the local credentials from `picky-server/.env`:

```bash
VERIFY_ADMIN_URL=http://127.0.0.1:4173 \
VERIFY_API_URL=http://127.0.0.1:3100/api/v1 \
VERIFY_ADMIN_EMAIL="$DEV_ADMIN_EMAIL" \
VERIFY_ADMIN_PASSWORD="$DEV_ADMIN_PASSWORD" \
VERIFY_PICKER_EMAIL=picker@example.com \
VERIFY_PICKER_PASSWORD="$DEV_PICKER_PASSWORD" \
VERIFY_FIXTURES=./verification/.local/fixtures.json \
npm run verify:smoke
```

The command exits non-zero if any route, API check or edge check fails. Use `--headed` to watch the
browser, or `npm run verify:smoke -- --headed`. Set `VERIFY_EVIDENCE_DIR` to keep a named run.

## Staging run

1. Point `DATABASE_URL` at the staging database (never production), run
   `npm run seed:admin-verification -- --out ...` from `picky-server`, then run the built console
   and `npm run verify:smoke` against the staging origins. The fixture loader refuses
   `NODE_ENV=production`; it does not check the host name, so confirm the target before running.
2. Use a real non-admin picker account. The smoke checks anonymous `401`, picker `403` on every
   admin read endpoint, and that a stored picker session lands on `/sign-in`.
3. Put the variables above in an untracked `verification/.env` (gitignored) and run
   `node --env-file=verification/.env verification/smoke.mjs`.

No deployment is part of this kit. It does not call Vercel, Cloudflare or any deploy command.

## Evidence pack

Each run writes:

- `summary.md` — environment, commit, fixture zone, pass/fail table for every route, API/edge
  checks, and failure details (console errors, page errors, failed API requests).
- `results.json` — the same structured result for tooling; credentials are not written.
- `fixtures.json` — the manifest printed by the fixture loader (IDs and marker values).
- `screenshots/` — one full-page screenshot per route and edge check.

`verification/.gitignore` keeps `.env`, `.local/` and `evidence/runs/` out of git. Attach a run
directory to the staging sign-off instead of committing screenshots.

## Safety

- After the sign-in call, smoke requests are `GET` only. Signing in creates refresh tokens; the run does not mutate data.
- The fixture loader writes only its own deterministic rows and refuses production.
- Webhook URLs, passwords, access/refresh tokens and cookies are never written to evidence.
- The map's OpenStreetMap tile failures are recorded as failed requests but do not fail the route;
  API `401`/`403`, API `5xx` and uncaught page errors do.
