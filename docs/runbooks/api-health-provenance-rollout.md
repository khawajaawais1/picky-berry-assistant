# Rollout: API health provenance + pending migrations

Production rollout for the work in PR #136 (health provenance, console skew warning, deployed-surface
check) plus the two migrations the production database is missing. It was written on 2026-11-30 for
the operator with production access. Nothing here is run by CI, and the rollout had not been executed
when this was written.

If PR #136 is already merged, start at section 1 and use the merge commit as `MAIN_SHA`; the merge in
section 3 is then already done.

Related:

- [API deploy setup](../../picky-server/README.md#deploying-to-vercel) — Vercel project and environment
- [Console verification kit](../../admin/verification/README.md) — `verify:deploy`, `verify:surface`
- [Feature E5 notes](../features/E5-admin-tools.md) — the admin routes and operations console

Production targets used below:

```bash
export API_ORIGIN=https://picky-berry-assistant.vercel.app
export API="$API_ORIGIN/api/v1"
export ADMIN_ORIGIN=https://admin-gray-three-78.vercel.app
export REPO=khawajaawais1/picky-berry-assistant
```

Current live baseline: `GET $API/health` returns only `{"status":"ok","db":"ok"}`. That is the old
build; it has no `build_sha` or `migrations`.

## 0. Scope and preconditions

Pending migrations are exactly:

| Migration | What it does | Rollback |
|---|---|---|
| `0017_ops_alerts` | Creates `ops_alert_state`, the per-check alert dedupe table used by the operations-alert cron. Enables RLS. | `DROP TABLE ops_alert_state` |
| `0018_audit_query_indexes` | Adds `audit_log_target_ix`, `audit_log_action_ix`, `audit_log_request_ix` concurrently (no write-blocking lock). | Drops the three indexes concurrently |

There is **no `0016`** in this repository; do not create or look for one. Both migrations are
additive and safe to apply while the old API is still serving. `0018` is a JS migration that opts
out of the runner's transaction (`pgm.noTransaction()`) and builds each index with
`CREATE INDEX CONCURRENTLY`, so writes stay open. It still waits for older transactions; a failed
build leaves an `INVALID` index that must be dropped concurrently before retrying.

Preconditions:

- [ ] PR #136 is `OPEN`, `MERGEABLE`, and its CI is green: `admin`, `server`, CodeQL, dependency
      review, secret scan. Required branch checks are `admin` and `server`.
- [ ] Vercel access to **both** projects: API (root `picky-server`, team that owns
      `picky-berry-assistant.vercel.app`) and console (root `admin`).
- [ ] Production database access from a machine that can reach it, with `psql`, `pg_dump` and Node
      available.
- [ ] The console's Vercel project has the Deployment Check
      `Vercel - picky-admin: post-deploy smoke` selected (or you accept that the check runs but does
      not block promotion).
- [ ] Repository secrets `ADMIN_TEST_EMAIL` / `ADMIN_TEST_PASSWORD` exist and name a **dedicated
      admin test account**, not a person's account.
- [ ] You know the production API `DATABASE_URL` (the API project's Production env). The migration
      command must target **that same database**.

Do not paste production credentials into chat, tickets or shell history. Export them in your shell:

```bash
export PROD_DB_SESSION='postgresql://…'   # direct or session connection, not :6543 transaction pooler
```

Use a direct/session connection for migrations. Supabase's transaction-mode pooler on port 6543 can
break transactional DDL and advisory locking.

## 1. Preflight: CI, migrations, backup

### 1.1 Confirm the PR and record the console/API branch head

```bash
gh pr view 136 --repo "$REPO" --json state,mergeable,headRefOid
gh pr checks 136 --repo "$REPO"
```

Expected: `OPEN`, `MERGEABLE`, all checks `pass`. The head must include the newest-migration fix
(`fix(api): report the newest applied migration, not the last applied`).

### 1.2 Compare the repository migrations with the production ledger

Runs on Node with the API's existing `pg` dependency, so no `psql` is needed. It prints the ledger gap,
the migration objects and any invalid index; the connection string comes from `PROD_DB_SESSION`, is
never echoed, and every query runs inside `BEGIN TRANSACTION READ ONLY`. Exit codes: `0` ready or
already migrated, `1` stop condition, `2` unset URL or connection failure.

```bash
cd "$(git rev-parse --show-toplevel)/picky-server"

PROD_DB_SESSION='postgresql://…' npm run db:preflight

# If the API connects with DB_SSL=require:
DB_SSL=require PROD_DB_SESSION='postgresql://…' npm run db:preflight
```

Expected before rollout (the ledger is at `0015_analytics`):

```text
database             | <the API database>
ledger_rows          | 14
pending_migrations   | 0017_ops_alerts, 0018_audit_query_indexes
ops_alert_state      | (null)
audit_log            | audit_log
audit_log_target_ix  | (null)
audit_log_action_ix  | (null)
audit_log_request_ix | (null)
invalid_indexes      | (none)
```

`ledger_rows` is 14 before and 16 after both migrations; that 16 is the `applied` value health reports.
Stop and investigate if:

- `pending_migrations` lists anything other than the two names above — a different baseline;
- `ops_alert_state` is not null — a table created by hand without a ledger row; do **not** run `0017`,
  reconcile the ledger deliberately;
- `invalid_indexes` is not `(none)` — a failed concurrent build; drop that index concurrently before
  retrying `db:migrate`;
- `ledger_rows` is not 14 — confirm you are pointed at the production database.

If `0018` is already present but `0017` is not, the ledger is out of order; apply `0017` with
`--no-check-order` (section 2) only after confirming that is the sole gap.

### 1.3 Check the index-build cost

```bash
psql "$PROD_DB_SESSION" -v ON_ERROR_STOP=1 -c "
  SELECT count(*) AS audit_rows,
         pg_size_pretty(pg_total_relation_size('audit_log')) AS audit_size
  FROM audit_log;"
```

Concurrent builds do not block writes, but each one takes time and waits for older transactions to
finish. Use the size to estimate the build and keep long-running transactions off `audit_log` during
the rollout.

### 1.4 Take a backup

```bash
pg_dump "$PROD_DB_SESSION" \
  --format=custom --no-owner \
  --file="$HOME/picky-pre-health-$(date -u +%Y%m%dT%H%M%SZ).dump"
ls -lh "$HOME"/picky-pre-health-*.dump | tail -1
```

Record the file path. If the provider has its own snapshot/PITR, confirm a recent one exists as well.
Verify the dump is non-empty before proceeding.

## 2. Apply the migrations (before merging or deploying)

Migrations are **not** run by Vercel. Apply them before the merge so the API deployment never starts
against a missing table. The old API remains compatible because both migrations are additive.

```bash
cd picky-server

DATABASE_URL="$PROD_DB_SESSION" DB_SSL=require \
  npx node-pg-migrate up \
    --migrations-dir migrations \
    --envPath /dev/null
```

`--envPath /dev/null` makes the command ignore any local `.env`; the exported `DATABASE_URL` is the
production target. This is equivalent to `npm run db:migrate` without the local env file.

Expected: `Migrating files: 0017_ops_alerts, 0018_audit_query_indexes` and a successful exit.
`node-pg-migrate` normally runs the batch in a transaction. `0018` opts out because
`CREATE INDEX CONCURRENTLY` cannot run inside one: if it fails, `0017` may already be committed and
an `INVALID` index can remain.

If the runner reports the ledger order is broken and section 1.2 confirmed only `0017` is missing:

```bash
DATABASE_URL="$PROD_DB_SESSION" DB_SSL=require \
  npx node-pg-migrate up --no-check-order \
    --migrations-dir migrations --envPath /dev/null
```

If the runner rejects TLS, append `?sslmode=require` to the URL. `DB_SSL` is the API's variable; the
connection string is authoritative for the runner.

### 2.1 Verify the ledger and objects

```bash
psql "$PROD_DB_SESSION" -v ON_ERROR_STOP=1 -c \
  "SELECT name, run_on FROM pgmigrations ORDER BY name;"

psql "$PROD_DB_SESSION" -v ON_ERROR_STOP=1 -c "
  SELECT to_regclass('public.ops_alert_state') AS ops_alert_state,
         to_regclass('public.audit_log_target_ix') AS audit_log_target_ix;"
```

Expected:

- ledger contains `0017_ops_alerts` and `0018_audit_query_indexes` (plus all earlier names, `0016`
  absent);
- `ops_alert_state` is `ops_alert_state`;
- the index regclass is `audit_log_target_ix`.

If the database was at `0015_analytics`, the ledger now has **16 rows**; that is the `applied` value
health will report.

The old API still returns `{status,db}` only — expected; health provenance arrives with the API
deployment.

## 3. Merge PR #136 and deploy the API

Merge only after section 2. Vercel builds as soon as the merge lands and does not wait for GitHub
Actions.

```bash
# Squash-merge in the GitHub UI, or:
gh pr merge 136 --repo "$REPO" --squash

git fetch origin main
export MAIN_SHA=$(git rev-parse origin/main)
echo "$MAIN_SHA"
```

Record `MAIN_SHA`. Both Vercel projects (API root `picky-server`, console root `admin`) will build
from it.

Watch the API deployment in the API project. Poll health until it serves `MAIN_SHA`:

```bash
until [ "$(curl -fsS "$API/health" | jq -r '.build_sha // empty')" = "$MAIN_SHA" ]; do
  sleep 10
done
curl -fsS "$API/health" | jq
```

Expected:

```json
{
  "status": "ok",
  "db": "ok",
  "version": "1.0.0",
  "build_sha": "<MAIN_SHA>",
  "migrations": {
    "installed": true,
    "applied": 16,
    "latest": "0018_audit_query_indexes"
  }
}
```

`applied` is the ledger count; `latest` is the highest applied migration, not the most recently run
one. A future migration makes `latest` newer than `0018`, which is fine.

If `build_sha` is `null`, the runtime did not receive commit provenance. Either enable
**Settings → Environment Variables → access to System Environment Variables** in the API project, or
set a Production env var `BUILD_SHA` to `MAIN_SHA` and redeploy the API. `BUILD_SHA` must be updated
on every subsequent deploy if you choose that route.

If `migrations.installed` is `false`, the API is reading a different database than the ledger you
just migrated. Compare the API project's `DATABASE_URL` with `PROD_DB_SESSION` before doing anything
else.

### 3.1 API surface checks

```bash
cd admin
API_BASE_URL="$API" npm run verify:surface
API_BASE_URL="$API" npm run verify:routes
```

Expected:

```text
PASS admin surface: 19 admin routes, 27 query params and 180 response fields match
PASS admin routes: alerts 401; verdict 401; trust 401
```

Before this rollout the same commands fail with three missing routes, three missing query params and
three missing response fields — that is the drift this deployment closes.

`/docs-json` is assembled from `admin.yaml`, so the surface diff cannot prove the controllers are
registered. The route probes request each new route without credentials and require `401`. The
pre-merge `server` workflow runs both commands against a locally built API, and applies `0017` and
`0018` through `node-pg-migrate` to a disposable database, so a missing controller or a broken
no-transaction index build fails CI before merge.

The post-deploy smoke performs these probes automatically (section 4.1, check 10). To check by hand
(a missing route returns `404`, a protected one `401`):

```bash
curl -s -o /dev/null -w 'alerts  %{http_code}\n' "$API/admin/operations/alerts"
curl -s -o /dev/null -w 'verdict %{http_code}\n' -X POST \
  "$API/admin/reports/00000000-0000-4000-8000-000000000000/verdict"
curl -s -o /dev/null -w 'trust   %{http_code}\n' -X PATCH \
  "$API/admin/users/00000000-0000-4000-8000-000000000000/trust"
```

Expected: `401` for all three. Any `404` means the API deployment is not `MAIN_SHA`.

`/docs-json` should list 19 admin paths:

```bash
curl -fsS "$API_ORIGIN/docs-json" \
  | jq -r '.paths | keys[] | select(startswith("/admin/"))' | wc -l
```

## 4. Let the console deploy and pass its check

The console deploys from the same merge. If its Deployment Check runs before the API is ready, it can
fail on the health-provenance or surface step while production stays held on the previous console
deployment. That is recoverable: once `GET $API/health` is green, redeploy the same `MAIN_SHA`
console build in Vercel (**Redeploy**, or `cd admin && npx vercel --prod` at that commit) so the
check runs again.

First confirm the deployed console metadata:

```bash
curl -fsS "$ADMIN_ORIGIN/version.json?smoke=$(date +%s)" | jq
```

Expected:

- `build_sha` equals `MAIN_SHA`;
- `api_base_url` equals `$API`;
- `deployment_id` is present (requires Vercel system env vars).

If the stable alias is still the old deployment because the check holds promotion, use the deployment
URL Vercel shows for `MAIN_SHA` in the commands below.

### 4.1 Run the post-deploy smoke by hand (optional if the Deployment Check is running)

```bash
cd admin
npx playwright install chromium        # once per machine
ADMIN_URL="$ADMIN_ORIGIN" \
API_HEALTH_URL="$API/health" \
ADMIN_TEST_EMAIL='<dedicated-admin-email>' \
ADMIN_TEST_PASSWORD='<dedicated-admin-password>' \
EXPECTED_BUILD_SHA="$MAIN_SHA" \
EXPECTED_DEPLOYMENT_ID='<dpl_…>' \
npm run verify:deploy
```

Add `VERCEL_AUTOMATION_BYPASS_SECRET='<secret>'` only if Deployment Protection is enabled.

Every line must pass:

1. deployed build identity and API base
2. login CORS preflight for the production console
3. Vercel `ignoreCommand` builds when previous SHA is missing
4. Vercel `ignoreCommand` skips an unchanged admin tree
5. admin sign-in page, assets and security headers
6. browser sign-in, CSP and same-origin API health
7. authenticated admin login, session and logout
8. **API health, build and migration provenance**
9. **deployed admin surface matches admin.yaml**
10. **unauthenticated admin routes are served** — `GET /admin/operations/alerts`,
    `POST /admin/reports/:id/verdict` and `PATCH /admin/users/:id/trust` answer `401`, not `404`

Confirm the GitHub status the workflow reports on `MAIN_SHA`:

```bash
gh api "repos/$REPO/commits/$MAIN_SHA/statuses" \
  --jq '.[] | select(.context == "Vercel - picky-admin: post-deploy smoke") | {state, description, target_url}'
```

Expected: `state: success`. If the check is selected in Vercel, production promotion is held until
this success.

## 5. Final post-deploy checks

Run these in order and record the results.

### 5.1 API health and provenance

```bash
curl -fsS "$API/health" | jq '{status, db, version, build_sha, migrations}'
```

Pass:

- `status` and `db` are `ok`;
- `build_sha` equals `MAIN_SHA` (or a 7+ character unambiguous prefix);
- `migrations.installed` is `true`;
- `migrations.latest` is `0018_audit_query_indexes` (or newer);
- `migrations.applied` equals the ledger count.

### 5.2 Database ledger agrees with health

```bash
psql "$PROD_DB_SESSION" -Atc "SELECT count(*) FROM pgmigrations;"
[ "$(curl -fsS "$API/health" | jq -r '.migrations.applied')" = \
  "$(psql "$PROD_DB_SESSION" -Atc 'SELECT count(*) FROM pgmigrations;')" ] \
  && echo "health applied count matches ledger"
```

### 5.3 Surface and routes

`npm run verify:surface` must pass with
`19 admin routes, 27 query params and 180 response fields match`, `npm run verify:routes` must report
`alerts 401; verdict 401; trust 401`, and the manual curls above must all be `401`.

### 5.4 Console shows no skew

Sign in to `$ADMIN_ORIGIN` with the dedicated admin account and check:

- no amber **API skew** strip above the page;
- the deployment badge shows the API build SHA next to the API version;
- **Operations** loads the alerts card (`GET /admin/operations/alerts` succeeds);
- **Moderation** can open a report with the verdict actions;
- **Accounts → account detail** shows the trust editor.

A browser-console shortcut, after the shell loads:

```js
document.querySelector('.skew-warning')   // must be null
```

The skew notice is expected only for a missing API build SHA, a missing ledger, or a database behind
the console's newest migration. It is **not** shown for a different build SHA or an ahead database.

### 5.5 Logs

In the API project's Vercel logs, watch for ~15 minutes for:

- `relation "ops_alert_state" does not exist` — 0017 was applied to a different database than the
  API uses;
- `500` on `/admin/operations/alerts`, `/admin/reports/:id/verdict`, `/admin/users/:id/trust` — the
  API build is not `MAIN_SHA` or the schema is behind;
- pool saturation (`DB_POOL_MAX=2` per function instance) — unrelated to migrations, but the new
  routes add queries.

`0018` only affects query planning; its effect is slower audit filters disappearing, not a visible
response change.

### 5.6 CI on `main`

The merge also runs the `admin` and `server` workflows on the new `main` commit. Confirm they finish
green even though Vercel does not wait for them:

```bash
gh run list --workflow=server.yml --branch main --limit 1
gh run list --workflow=admin.yml --branch main --limit 1
```

## 6. Failure handling and rollback

| Symptom | Cause | Action |
|---|---|---|
| `db:migrate` fails | SQL error, lock timeout, wrong DB | `0018` is outside the batch transaction, so `0017` may already be applied. Fix the cause; do not retry blindly against a different URL. |
| `0018` fails mid-build | A concurrent index build could not finish | `0017` may be applied. Find and `DROP INDEX CONCURRENTLY` any `INVALID` index (`SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid`), then rerun `db:migrate`. |
| Health `migrations.installed: false` | API `DATABASE_URL` points at another database/schema | Fix the API env or migrate the correct database. Do not set the field by hand. |
| Health `latest` behind `0018` | Ledger did not receive both rows, or API reads another DB | Compare `pgmigrations` in the API database; rerun `db:migrate` only if the rows are genuinely missing. |
| Health `build_sha: null` | Vercel system vars unavailable | Set `BUILD_SHA=MAIN_SHA` in Production and redeploy, or enable system env vars. |
| Surface check still fails | API not `MAIN_SHA`, or `/docs-json` is from an older deployment | Confirm `build_sha`; redeploy API from `MAIN_SHA`; re-fetch `/docs-json` with a cache-busting query. |
| Console post-deploy failed on provenance/surface | Check ran before the API was ready | Redeploy the console at `MAIN_SHA` after API health passes; do not skip the check. |
| Console shows **API skew** | API health lacks provenance/ledger or is behind | Check section 5.1; the strip is telling the truth. |
| New admin routes 500 | 0017 missing in the API's database | Apply `0017` to the API database; check `to_regclass('public.ops_alert_state')`. |

Rollback order:

1. **API only:** Vercel → API project → Deployments → previous production deployment → **Instant
   Rollback** / **Promote**. Keep both migrations in place; they are additive and the old API ignores
   them.
2. **Console only:** Vercel → console project → previous production deployment → **Instant Rollback**
   / **Promote**. The old console does not warn about provenance.
3. **Schema:** normally do not roll back during this rollout. If `0017`/`0018` themselves are wrong,
   roll the API back first, then either restore the dump from section 1.4 or run
   `DATABASE_URL="$PROD_DB_SESSION" DB_SSL=require npx node-pg-migrate down --migrations-dir migrations --envPath /dev/null`
   twice (removes `0018`, then `0017`); the target database must be explicit. Dropping
   `ops_alert_state` breaks the new API's alert dedupe; only do it after the API rollback.

Never restore a backup over production while the new API is serving without first rolling the API
back — the new code expects the new objects.

## 7. Closure record

Fill this in and keep it with the deploy:

| Item | Value |
|---|---|
| PR merged / `MAIN_SHA` | |
| Backup file + timestamp | |
| `db:migrate` result | |
| Ledger names after migration | |
| `GET /api/v1/health` JSON | |
| Surface result (`routes / params / fields`) | |
| Route probes (`alerts / verdict / trust`) | |
| Console `/version.json` build SHA | |
| Console skew strip absent | |
| Post-deploy check status URL | |
| API logs watched until | |

The rollout is complete when: migrations are in the ledger, API health reports `MAIN_SHA` and
`latest: 0018_audit_query_indexes`, the surface check passes all 19 routes / 27 params / 180 fields,
the three new routes answer `401` without credentials, the console shows no skew, and
`Vercel - picky-admin: post-deploy smoke` is `success` on `MAIN_SHA`.
