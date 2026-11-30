# admin/ — operator console (feature E5)

A separate web application for the people who operate Picky. It is the "operator surface"
ADR-012 requires: the field app ships no privileged capability, and this client never runs on a
picker's phone.

Plan and status: [`../docs/features/E5-admin-tools.md`](../docs/features/E5-admin-tools.md).
API contract: [`../picky-server/docs/openapi/admin.yaml`](../picky-server/docs/openapi/admin.yaml).

## What it does

| Screen | Purpose |
|--------|---------|
| Overview | zone coverage, score freshness, report/visit volume, queue depth, recent audit |
| Operations | server-side freshness, coverage, queue-age, lease/stuck and data-quality checks with runbook links, recent alert deliveries with transition and delivery outcome, unavailable capabilities, and running jobs with heartbeat and lease state |
| Analytics | daily reports/visits/signups, jobs finished, species coverage, score distribution |
| Zones | search by name/H3/id, filter by species, sort, open a zone |
| Zone detail | scores with confidence and ripeness, 30-day history, stored explanation, species fit, reports, visits, jobs |
| Queue | filter jobs, read payloads and errors, inspect worker/lease/heartbeat and stuck state, retry a finished job, optional live refresh |
| Moderation | triage reports by rating, reporter trust, age, species and zone; read each report's visibility history; hide or restore with an audited reason (visibility only, never trust) |
| Accounts | search accounts, see trust and activity, change a role (audited), open an account |
| Account detail | identity, trust, active sessions, reports, visits and audit; revoke sessions with a reason |
| Feature lab | send any API request with the admin token, presets, recompute/retry actions |
| Audit log | search every privileged mutation or refusal by actor, action, target, request id or outcome; inspect reason and before/after evidence; open a report target directly from its visibility history |

## Requirements

- Node.js 24 (the repository's CI version)
- A running `picky-server` with a database migrated to `0009_job_leases.sql`
- An account whose role is `admin`

## Local setup

```bash
cd admin
npm ci
cp .env.example .env        # optional; empty means the dev proxy
npm run dev                 # http://localhost:5173
```

Without `VITE_API_BASE_URL`, Vite proxies `/api` to `http://localhost:3000`, which is
`picky-server`'s default port. With it set, the browser calls that origin directly and the API's
CORS policy must allow the admin origin.

Create the first admin in `picky-server`:

```bash
cd ../picky-server
npm run db:migrate
npm run make-admin -- you@example.com
```

## Checks

```bash
npm run typecheck
npm run lint
npm test
npm run openapi:check
npm run build
npm run verify:surface     # needs a running API
```

`npm test` runs the Vitest/Testing Library harness. `npm run verify:test` runs the node:test
suite for the staging verification kit, the protected-admin bypass scoping regression, and the
Vercel missing-previous-SHA regression guard. The browser regression needs Chromium; install it
once locally with `npx playwright install chromium`.
`npm run openapi:check` regenerates `src/api/schema.d.ts` from the server's `admin.yaml` and
fails if the committed file differs; CI also runs it when either the admin app or the contract
changes. `npm run build` writes a static bundle to `dist/`. `vercel.json` rewrites unknown paths
to `index.html`, so the client-side routes work on a static host. `npm run verify:deploy` is the
post-deploy check with the environment shown below.

`npm run verify:surface` fetches the deployed API's `/docs-json` and diffs its admin routes,
query parameters and documented response fields against
[`picky-server/docs/openapi/admin.yaml`](../picky-server/docs/openapi/admin.yaml). It exits non-zero
and prints every gap when the API is behind the contract, so an older deployment cannot pass as
current. Set `API_BASE_URL` (default `http://localhost:3000/api/v1`); `/docs-json` is read from
the same origin. The post-deploy smoke runs the same check automatically.

## Target environment and deploy provenance

The shell shows the target environment next to the console build SHA and the API version returned
by `GET /health`. The environment is derived from the resolved API origin, not a separate flag:
loopback/private hosts are **Local**, staging/preview hosts are **Staging**, and any other deployed
host is **Production**. The build SHA comes from `VITE_BUILD_SHA`, then the Vercel/GitHub commit
SHA, then local git HEAD, injected by `vite.config.ts`. Vercel supplies its commit SHA automatically.
The same build emits `version.json` with `build_sha`, `version`, `api_base_url` and, when Vercel
exposes system environment variables, `deployment_id`. The API base is the exact `__ADMIN_API_BASE__`
value the client uses, not a separately maintained copy.

`GET /health` also returns `build_sha` (from `BUILD_SHA`, `VERCEL_GIT_COMMIT_SHA`,
`GIT_COMMIT_SHA` or `SOURCE_VERSION`) and the applied migration ledger read from
`node-pg-migrate`'s `pgmigrations` table (`installed`, `applied`, `latest`). The shell compares
that with its own build and with the newest migration in `picky-server/migrations` (injected at
build time) and shows an **API skew** notice above the page only when the API cannot prove it is
current: it reports no build SHA, has no migration ledger, or its database is behind this console's
newest migration. A different build SHA and a database ahead of the console are not skew, because
the console and API deploy separately. Local development never warns, because `npm run dev` has no
deployment to skew.

Privileged mutations (report hide, role change, session revoke, job retry, analytics refresh,
score recompute and mutating Feature lab requests) require typing `production` when the target is
Production. Local and staging keep the existing confirmation (and the audit reason where the
action requires one). The API enforces the same rule server-side: a production mutating admin
request must send `X-Admin-Production-Confirmation: production` or it returns
`403 PRODUCTION_CONFIRMATION_REQUIRED`. Report restore is exempt because it widens visibility.

The generated schema is committed. New endpoint types should alias it directly; the older
hand-written interfaces remain because several response schemas are still
`additionalProperties: true` in the contract.

## Staging verification kit

`verification/` contains deterministic edge-case fixtures and a Playwright smoke that visits
every route, checks the admin authorization matrix, exercises hidden/visible/deleted-account
tooling and writes an evidence pack (`summary.md`, `results.json`, screenshots). It is read-only
apart from signing in and loading its own fixture rows, and it never deploys. The companion D7
check (`verification/d7-trust-verdict.mjs`, `npm run verify:d7`) exercises the write paths: the
trust editor and the confirm/reject verdicts through the API and the built console, including the
audit before/after, then drains the worker so a real verdict's `recompute_zone_score` job applies
the new trust weight and the persisted score (API and console) is asserted. See
[`verification/README.md`](./verification/README.md) for the local database, ML service, fixture
manifest, `verify:smoke` environment, D7 run and staging procedure.

## Deployment

### Vercel

The console deploys to production **automatically when a change to `admin/` is merged into
`main`**, and Vercel creates a preview deployment for every push to a pull request branch.
`vercel.json` carries everything that can live in the repository:

- build settings (Vite, `npm ci`, `npm run build`, output `dist/`), the SPA rewrite and the
  security headers;
- no `git.deploymentEnabled` restriction: Vercel's default deploys every branch, using `main`
  as production and every other branch as a preview;
- `ignoreCommand`: the build is skipped when nothing under `admin/` changed since the last
  deployment (`VERCEL_GIT_PREVIOUS_SHA`), so a server-only or docs-only merge does not redeploy.
  If that commit is not in Vercel's clone, the command exits 1 so the build runs instead of
  failing the deployment.

One-time setup in the Vercel dashboard (needs someone who can install the Vercel GitHub app on
`khawajaawais1/picky-berry-assistant`):

1. **Add New → Project → Import** the repository.
2. **Root Directory:** `admin`. Framework and commands are read from `vercel.json`.
3. **Production Branch:** `main` (Project → Settings → Git; it is the default).
4. **API origin:** `.env.production` sets `VITE_API_BASE_URL` to the deployed `picky-server`,
   `https://picky-berry-assistant.vercel.app/api/v1`. To point elsewhere, set
   `VITE_API_BASE_URL` in Vercel (Production); the dashboard value wins. It is compiled into the
   bundle, so redeploy after changing it. The build **fails on purpose** when it is missing or
   not `https`: without it the console would call its own static domain instead of the API.
   A local `npm run build` also uses this file, so `vite preview` talks to production; use
   `npm run dev` (proxy to `localhost:3000`) for local work.
5. **API CORS:** the production console is `https://admin-gray-three-78.vercel.app`. Set
   `CORS_ORIGINS` on the API (Production) to that exact bare origin, comma-separated with any
   other allowed origins, then redeploy the API. The API allows only listed origins and rejects a
   wildcard; its default is localhost-only, so the deployed console must be listed explicitly.
   Verify the deployed allowlist before signing in:

   ```bash
   curl -s -D - -o /dev/null -X OPTIONS \
     https://picky-berry-assistant.vercel.app/api/v1/auth/login \
     -H 'Origin: https://admin-gray-three-78.vercel.app' \
     -H 'Access-Control-Request-Method: POST' \
     -H 'Access-Control-Request-Headers: content-type' \
     | grep -i access-control-allow-origin
   ```

   It must print `access-control-allow-origin: https://admin-gray-three-78.vercel.app`.

Vercel starts the production build as soon as the merge lands; it does not wait for the branch's
GitHub Actions checks. Branch protection on `main` (required `admin` / `server` checks) keeps a
failing change out of `main`, and the post-deploy Deployment Check below holds the build from
the production domain until its smoke passes.

To deploy by hand from `admin/`: `npx vercel --prod`.

After a deploy, sign in and open **Operations** and **Map**. "API not reachable" or a sign-in
form that says “The API at … could not be reached.” means `VITE_API_BASE_URL` or the API's
`CORS_ORIGINS` is wrong — check the `access-control-allow-origin` header with the `curl`
preflight above before retrying credentials. "Not integrated with the API yet" means that API
version lacks the endpoint (deploy the matching `picky-server`).

`/api/*` is never rewritten to `index.html`, so a wrong API base fails visibly instead of returning the SPA's HTML.

### Post-deploy smoke

The check runs automatically for production deployments. When the admin project is connected
through Vercel for GitHub, Vercel emits `vercel.deployment.ready`; the
[`admin-post-deploy.yml`](../.github/workflows/admin-post-deploy.yml) workflow reads that
payload's own deployment URL, Git SHA and deployment ID. It does not accept URL or SHA inputs and
does not checkout the workflow's default-branch SHA. The workflow reports the commit status
`Vercel - picky-admin: post-deploy smoke`, which must be selected in the Vercel project's
Deployment Checks before it can hold a production promotion.

One-time setup in the Vercel project:

1. Enable **Settings → Environment Variables → Enable access to System Environment Variables**.
   Without `VERCEL_DEPLOYMENT_ID` the deployed version metadata cannot prove which deployment it
   came from, and the check fails closed.
2. Add the repository variable `VERCEL_ADMIN_PROJECT_ID` with the admin project's `prj_…` ID. The
   workflow ignores production events from other Vercel projects in this repository.
3. Create a dedicated admin account for this check, not a person's admin account (in
   `picky-server`, `npm run make-admin -- <email>`), and add the repository secrets
   `ADMIN_TEST_EMAIL` and `ADMIN_TEST_PASSWORD`. The authenticated browser smoke signs in as
   this account through the real form and signs out again.
4. Optionally set the repository variable `ADMIN_API_HEALTH_URL`; otherwise the smoke uses the
   production API health endpoint already documented in `deploy.mjs`. Its origin and path define
   the required built API base, and the smoke derives the health probe from the build's own base.
5. In **Settings → Build and Deployment → Deployment Checks**, add a GitHub check named
   `Vercel - picky-admin: post-deploy smoke`. Keep automatic production aliasing enabled. Until
   that check is selected, the workflow result is visible but does not block promotion.
6. Merge the workflow to the default branch. GitHub only runs `repository_dispatch` workflows from
   the default branch.

The workflow runs for production deployments only; preview deployments are not gated. For local
debugging, run the same command with explicit values:

```bash
ADMIN_URL=https://<deployed-console> \
API_HEALTH_URL=https://picky-berry-assistant.vercel.app/api/v1/health \
ADMIN_TEST_EMAIL=<dedicated-admin-email> \
ADMIN_TEST_PASSWORD=<dedicated-admin-password> \
EXPECTED_BUILD_SHA=$(git rev-parse HEAD) \
EXPECTED_DEPLOYMENT_ID=<dpl_...> \
VERCEL_AUTOMATION_BYPASS_SECRET=<bypass-secret> \
npm run verify:deploy
```

The bypass secret is only needed when Vercel Deployment Protection is enabled. Without it, the
sign-in page redirects to Vercel SSO and the check reports that protection is active. The check
verifies that `/sign-in` serves the built console, that `/version.json` reports the expected
commit, deployment ID and an `api_base_url` whose origin and full path match the base of
`API_HEALTH_URL`, that every script/stylesheet/image referenced by the sign-in page returns its
expected content type, and that the CSP and security headers from `vercel.json` are present. Both
the API health fetch and the browser CORS probe use the health URL derived from the build's
`api_base_url`, so a wrong API path fails even when the origin is correct. It sends an
`OPTIONS /auth/login` preflight with the production console origin
(`https://admin-gray-three-78.vercel.app`) and fails unless the response carries the matching
`Access-Control-Allow-Origin`, then loads the real sign-in form in Chromium, fails on CSP console
violations, and proves an API health request from the admin origin passes CORS. The authenticated browser smoke then signs in as the dedicated
`ADMIN_TEST_EMAIL` account, verifies the tab-scoped `sessionStorage` session survives a reload,
checks that no auth material was copied to `localStorage` or cookies, loads the protected
`/operations` route, and signs out. It fails if any of those session or cookie properties regress.
The check also requires `/health` to report a `build_sha` and a `migrations.latest` at least as new
as the newest file in `picky-server/migrations`, and diffs the deployed `/docs-json` admin surface against
`picky-server/docs/openapi/admin.yaml`, printing every missing admin route, query parameter and
documented response field. The `server` workflow runs the same diff before merge against a locally
built API, then probes the three new admin routes without credentials. It then calls
`GET /admin/operations/alerts`,
`POST /admin/reports/:id/verdict` and `PATCH /admin/users/:id/trust` without credentials and
requires `401`; a `404` fails, because a route can be listed in the bundled `/docs-json` while the
running build never registered it. Install the browser once locally with
`npx playwright install chromium`.

The check also executes the actual Vercel `ignoreCommand` with a missing previous SHA and expects
exit `1` (build), then with an unchanged tree and expects exit `0` (skip). The same regression test
builds a temporary depth-1 clone, as Vercel does, and covers an unset previous SHA and a root
commit; it runs in `npm run verify:test`, so reverting to the raw `git diff` fails CI instead of
failing a production deployment.

### Other static hosts

Build with `VITE_API_BASE_URL=https://<api-origin>/api/v1 npm run build`, publish `dist/`, send
every unknown non-`/api` path to `index.html`, copy the headers from `vercel.json`, and add the
origin to `CORS_ORIGINS` (for the production console, `https://admin-gray-three-78.vercel.app`).

The bundle contains only the public API origin. No database URL, service key or JWT secret is
ever compiled into it.

## Security notes

- **Server-authorised.** Every `/api/v1/admin/*` route carries `@Roles('admin')`; this client's
  role gate is a convenience, not the control.
- **Tokens.** The access token lives in memory; the refresh token is in `sessionStorage`, which is
  tab-scoped. `localStorage` is never used. Moving the refresh token to an `HttpOnly` cookie needs
  an API change and a new ADR.
- **PII.** Emails and nicknames appear only on admin screens. No GPS track exists server-side
  (ADR-010), and none is shown here.
- **Audit.** Recompute, job retry, role changes and session revocation write `audit_log` in the
  same transaction, with reason, before/after state and outcome. The audit screen exposes the
  request id and evidence, and filters by actor, action, target, outcome and request id. Report
  visibility entries link back to the exact report in moderation. Rejected
  `403`/`409` privileged attempts are recorded by the API; the database trigger makes audit rows
  append-only.
- **Static-host headers.** `vercel.json` sends a strict Content-Security-Policy (scripts, styles,
  fonts and images from the console's own origin only; `connect-src` limited to `'self'` and
  HTTPS origins, since the API origin is fixed at build time), `frame-ancestors 'none'`,
  `nosniff`, `no-referrer`, HSTS and a deny-all Permissions-Policy. A host other than Vercel must
  send the same headers. The bundle has no inline scripts or styles, so the policy needs no
  `unsafe-inline`.
- **Trust is read-only by design.** Report visibility is implemented and audited without writing
  trust. Trust-changing verdicts and trust edits belong to features 6.5 and 6.3; the panel labels
  them as unavailable rather than inventing a rule.

## Layout

```
src/
  api/          client (refresh + RFC 9457 errors), response types
  auth/         session context, admin route gate
  components/   shell, UI primitives, dependency-free charts
  lib/          formatting, data hook, error messages
  pages/        one file per screen
  styles.css    design tokens and layout
```
