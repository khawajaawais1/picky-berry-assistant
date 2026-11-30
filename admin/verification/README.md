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
and three job rows, and upserts one verification zone and one soft-deleted account. It also creates
a fresh set of four D7 trust/verdict reports, because a report can be judged only once, and
removes the previous set by its own `submission_id = id` marker. Cleanup is scoped to that marker
in the verification zone and picker, never to ids read from a manifest, so a stale or copied
manifest cannot delete another report. It creates no passwords and never runs in production. Seed
the real admin and picker accounts separately.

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

Start the ML scoring service, which the D7 score drain uses for real (`ml/` needs Python 3.11+).
Run it from `ml/` so its model files resolve:

```bash
cd ml
python3.11 -m venv .venv
.venv/bin/pip install -r requirements.txt -r requirements-service.txt
ML_API_KEY=local-ml-key PYTHONPATH=. .venv/bin/uvicorn service.app:app \
  --host 127.0.0.1 --port 8100
```

Start the API against that database (keep it running in another terminal). `JOBS_RUN_TOKEN` is the
worker secret the D7 drain sends as `x-jobs-token`; `ML_MODE=live` makes the worker call the
service above instead of its built-in scoring client:

```bash
npm run build
PORT=3100 DB_SSL=disable DEV_AUTH_BYPASS=false \
DATABASE_URL="$DATABASE_URL" \
CORS_ORIGINS=http://127.0.0.1:4173 \
ML_MODE=live ML_SERVICE_URL=http://127.0.0.1:8100 ML_API_KEY=local-ml-key \
JOBS_RUN_TOKEN=local-jobs-token \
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

## D7 trust and verdict run

`verify:smoke` is read-only. The D7 check (feature 6.5) exercises the write paths instead: the
trust editor and the confirm/reject verdicts. Run it against the same local stack after re-running
the fixture loader, which creates fresh, unjudged reports:

```bash
cd picky-server
DATABASE_URL="$DATABASE_URL" DB_SSL=disable VERIFY_PICKER_EMAIL=picker@example.com \
  npm run seed:admin-verification -- --out ../admin/verification/.local/fixtures.json
cd ../admin
VERIFY_JOBS_TOKEN=local-jobs-token \
  node --env-file=verification/.env verification/d7-trust-verdict.mjs
```

The runner signs in as the admin and the picker, then:

- sets a user's trust with a reason and checks the `user.trust` audit row (before/after, actor,
  reason), the stored value and the queued `recompute_zone_score` job;
- refuses an out-of-range trust and a reason shorter than 10 characters;
- confirms a report (+0.05), rejects another (−0.10, hidden from public zone reads), refuses a
  second verdict with `REPORT_ALREADY_JUDGED`, and restores the rejected report without giving
  the trust back;
- drives the built console's trust dialog, the moderation drawer's confirm verdict and the audit
  drawer's before/after diff, with screenshots in the same evidence layout;
- drains the worker (`POST /internal/jobs/run`) for a real verdict: at trust 0 the crowberry
  baseline is 40 with no evidence, then the verdict raises trust to 0.05 and the worker + live ML
  service persist 42 with three reports counted and a higher evidence weight. The check fails if
  `/admin/ml/health` reports the mock scorer, so a stubbed score cannot pass;
- reloads the zone in the built console and asserts the displayed crowberry score equals the API
  score; `d7-04-recomputed-score.png` captures it.

The local sign-off run on 2026-11-29 is `verification/evidence/runs/2026-11-29T20-35-57-366Z/`:
`summary.md` and `results.json` record the completed job id, both scores and the trust/weight
transition, and `screenshots/d7-04-recomputed-score.png` shows the console's 42.

It writes data by design, so never point it at production. Re-run the fixture loader before each
run; the D7 reports it names are new, so an earlier verdict cannot block this run. The fixture
loader also seeds the deterministic `zone_model_scores` baseline the recompute handler needs.

**Reseed before `verify:smoke` after a D7 run.** Draining the queue reaps the fixture's expired
lease, and `verify:smoke` intentionally asserts that stuck job; a fresh seed (which recreates the
fixture jobs) restores it. `verify:smoke` itself is read-only, so running it before D7 needs no
reseed.

## Staging run

1. Point `DATABASE_URL` at the staging database (never production), run
   `npm run seed:admin-verification -- --out ...` from `picky-server`, then run the built console
   and `npm run verify:smoke` against the staging origins. The fixture loader refuses
   `NODE_ENV=production`; it does not check the host name, so confirm the target before running.
   For a deployed console, the API's `CORS_ORIGINS` must include its exact origin; the production
   console is `https://admin-gray-three-78.vercel.app`.
2. Use a real non-admin picker account. The smoke checks anonymous `401`, picker `403` on every
   admin read endpoint, and that a stored picker session lands on `/sign-in`.
3. Put the variables above in an untracked `verification/.env` (gitignored) and run
   `node --env-file=verification/.env verification/smoke.mjs`.

No deployment is part of this kit. It does not call Vercel, Cloudflare or any deploy command.

## Admin surface check

`npm run verify:surface` compares the deployed API with the contract this repository ships. It
fetches `<API origin>/docs-json`, resolves the admin routes, query parameters and documented
response fields against `picky-server/docs/openapi/admin.yaml`, and exits non-zero listing every
route, parameter or field the deployment lacks. Extra deployed routes are ignored because the API
may legitimately be ahead of the console.

```bash
# API_BASE_URL or VERIFY_API_URL; ADMIN_CONTRACT overrides the committed admin.yaml
API_BASE_URL=https://picky-berry-assistant.vercel.app/api/v1 npm run verify:surface
```

`/docs-json` is read from the API origin root, above `/api/v1`. The post-deploy smoke runs the same
check automatically, together with the `/health` build-SHA and migration-ledger assertions, so a
console deployment reports drift instead of shipping a console whose routes the API cannot serve.
The `server` workflow runs `verify:surface` and `verify:routes` before merge against an API built
from the pull request and served on loopback. A `/docs-json` document that does not match
`admin.yaml`, or an admin route that answers `404` instead of `401`, fails CI. `/docs-json` is built
from the same YAML, so the route probes are what prove the controllers are registered.
It also requests `GET /admin/operations/alerts`, `POST /admin/reports/:id/verdict` and
`PATCH /admin/users/:id/trust` without credentials and requires `401`. A `404` fails the check: the
route can be listed in the bundled `/docs-json` while the running build never registered it. The
route/param/field diff itself is covered by `verification/tests/api-surface.test.mjs` in
`npm run verify:test`.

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
