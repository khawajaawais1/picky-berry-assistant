# Feature E5 Deep Dive – Admin & verification tools

**Lead:** Salman (frontend) · **Co-owners:** Hassan (API), Sayeem (QA) · **Sprint(s):** 3–4 ·
**Status:** 🟡 all in-scope implementation is complete; staging verification is still pending

> This is the plan **and** the record of what the branch builds. The split between "built now"
> (§9) and "next" (§11) is deliberate: the panel operates what the API already stores, and does
> not invent the modules that do not exist yet.

**Scope decision (2026-11-29, updated):** trust-changing verdicts and the trust editor are now in
E5 (ADR 0012, which supersedes 0008). Zone geometry authoring and media review stay out: they
remain blocked on a zone geometry design and a media store with image bytes. The delivered admin
scope is the v1 panel, admin API, audit trail, report visibility control, trust editor and
confirm/reject verdicts.

All in-scope build work (phases 0–6e, 8a, 8c and 8d) is complete. Phase 7 is an operational
sign-off against staging and the deployed console; phase 8b is the owner-deferred scope above.

## 1. What we are building

The team needs one place to see what the service is doing, to exercise a feature without a
phone, and to make the few operator decisions the product already allows. That place is a
**separate web application for admins** — the "operator surface" ADR-012 requires. It is not a
screen in the field app: a field device must never hold a privileged token.

The panel answers three questions:

1. **Is the pipeline healthy?** Zone coverage, score freshness, queue depth, failed jobs,
   report and visit volume.
2. **What is in the data?** Search a zone, read its scores and explanations, read recent
   reports and visits, see what the database actually holds.
3. **Can I safely test a feature?** Trigger a score recomputation, retry a job, change an
   account's role, and send any API request from a request console — with every mutation
   recorded in an audit log.

**User stories**

1. As an admin, I want one dashboard of coverage, freshness and queue state, so I know whether
   a poor map is a data problem or a client problem.
2. As an admin, I want to search a zone and read its scores, inputs and reasons, so I can explain
   a strange score without opening a database client.
3. As an admin, I want to list and retry failed jobs, so a stuck pipeline does not need an SSH
   session.
4. As an admin, I want to change a teammate's role to admin, so onboarding does not need a
   command run on a laptop.
5. As a developer, I want a request console and quick actions, so I can test the API against the
   same data the app sees.
6. As an auditor, I want every privileged mutation recorded with actor, target and request id,
   so a change can be explained later.

**Acceptance criteria (definition of done)**

| # | Criterion | How we check |
|---|-----------|--------------|
| E5.1 | A non-admin token gets `403` from every `/api/v1/admin/*` route | API e2e test (picker token), and the SPA's role gate |
| E5.2 | An unauthenticated request gets `401` from every admin route | API e2e test |
| E5.3 | The dashboard shows zone coverage, latest score time, queue counts and 7-day volumes from the live database | Manual check against seeded/staging data; query review |
| E5.4 | Zone search filters by name/h3/id and species, with pagination and a sort order | Manual check; API contract in §4 |
| E5.5 | A zone page shows every current score, its explanation, recent reports, visits and jobs | Manual check |
| E5.6 | Recompute (all / one zone / one species) enqueues exactly one job per dedupe key | Existing behaviour + audit row |
| E5.7 | A finished job can be retried; a queued/running job cannot | API test of the conflict path; audit row |
| E5.8 | An admin can change another account's role, and cannot remove their own admin role | API test of the conflict path; audit row |
| E5.9 | Every privileged mutation writes actor, action, target, request id, before/after and outcome, with a reason where required | Query after each action |
| E5.10 | The panel builds, typechecks and has no console errors on the main routes | `npm run build`, `npm run verify:smoke` + evidence pack |
| E5.11 | No privileged token or personal data is placed in `localStorage` | Code review; session storage is tab-scoped |
| E5.12 | Refused `403`/`409` privileged attempts are recorded, and audit rows reject `UPDATE`/`DELETE` | API integration test; SQL trigger test |
| E5.13 | A worker claim has a live lease and heartbeat; expired claims are reaped, and stuck jobs are visible | SQL contract tests for claim/heartbeat/complete/reap; queue API |
| E5.14 | The shell shows whether the API origin is local, staging or production, plus the console build SHA and API version; destructive actions on production require typed confirmation | Unit tests for origin classification and typed confirmation; local smoke for the rendered provenance; live production review remains in phase 7 |
| E5.15 | The moderation drawer and audit screen show each report visibility verdict's actor, reason and before/after flags; report is an audit target and its audit entry links back to the report | API e2e for exact target filters and history; Vitest for the drawer, audit target link and transition rendering |

**Not in this feature:** zone geometry authoring, media review (the media module is unbuilt), push-alert authoring,
marketplace operations, user impersonation, automated moderation, and localisation of the panel
(operator surface ships in English; FI/EN remains the field app's contract).

Report **visibility** is in this feature: an admin can add or remove the `admin_hidden` flag so
a bad report leaves public reads, analytics and scoring. That action is audited and does not
change the reporter's trust. The trust editor (`PATCH /admin/users/:id/trust`) and the
`confirm`/`reject` verdicts are the audited, fixed-delta way to change it (ADR 0012).

## 2. Dependencies

| ID | Dependency | Owner | Needed by | Stub until ready | Status |
|----|------------|-------|-----------|------------------|--------|
| D1 | Accounts, sessions and `admin` role in `picky-server` | Hassan | Sign-in, role gate | `DEV_AUTH_BYPASS` locally; `make-admin` script | ✅ built |
| D2 | Zones, `zone_scores_current`, `zone_scores` | Awais / Hassan | Zone screens | `seed-dev-scores` | ✅ built |
| D3 | `jobs` table and `JobsService.enqueue` | Hassan | Queue, recompute, retry | none needed | ✅ built |
| D4 | `reports` / `visits` tables and their read/submit API | Hassan | Activity reads | seed scores; insert report/visit rows for local checks | ✅ tables + report API |
| D5 | `audit_log` | Hassan / Salman | Audit trail | migrations `0010`, `0011` in this branch | ✅ this branch |
| D6 | Live API origin + CORS for the admin origin | Sabih / Hassan | Deployed panel | local Vite proxy | ✅ `CORS_ORIGINS` allow-list + deploy login preflight check |
| D7 | Zone validation/moderation rules (6.5) | Hassan | Trust edits and validation verdicts | report visibility, trust editor and confirm/reject verdicts built (ADR 0012); verified locally end-to-end against a seeded API + built console + live ML service on 2026-11-29 (`verify:d7`: audit before/after, fixed trust deltas, hide-on-reject, single-judgement, and a drained verdict job that moved the persisted crowberry score 40→42 at trust 0→0.05, shown in the console); staging sign-off pending | 🟡 |

## 3. Architecture

```
admin/  (React SPA, static build)
   │  HTTPS + Bearer access token (15 min), refresh token (tab-scoped)
   ▼
picky-server  /api/v1/admin/*   ← every route @Roles('admin')
   │  SQL (pool, parameterised)
   ▼
PostgreSQL: zones · zone_species · zone_scores(_current) · reports · visits ·
            users · user_trust · jobs · audit_log
```

- **One public surface.** The panel talks only to `picky-server`; it never speaks to Postgres,
  Supabase or the Python worker directly. No service-role key ever reaches the browser.
- **Server owns authorisation.** The SPA hides actions a non-admin cannot take, but the API
  rejects them anyway. The role comes from the signed JWT claim, never from a request body.
- **Reuse, don't fork.** Sign-in, refresh rotation, error envelope, throttling and the RFC 9457
  problem shape are the existing auth API's. The panel adds no parallel auth system.
- **Static hosting.** Vite builds a static bundle; it can live on Vercel beside the API, or on
  any static host. `VITE_API_BASE_URL` is the only build-time setting.
- **Why a SPA and not Next.js.** No server rendering, SEO or server secrets are needed; a static
  SPA keeps the operator surface cheap and puts a hard boundary between browser code and the
  database. It also avoids a second server runtime in a €485/yr project.

## 4. API endpoints

All routes are under `/api/v1`, require a Bearer access token with `role=admin`, and return the
standard error envelope. Pagination is `page` (1-based) and `page_size` (default 25, max 100).

| Method & path | Returns |
|---------------|---------|
| `GET /admin/overview` | coverage, freshness, users/reports/visits/jobs counters, species, recent audit |
| `GET /admin/operations/health` | server-side health checks with thresholds, owners, runbooks, per-species breakdowns and unavailable capabilities |
| `GET /admin/operations/alerts?limit=` | recent operations-alert deliveries with check, transition, delivery outcome and HTTP error |
| `GET /admin/map?species=` | every zone as a map spot (centroid, best score, report count), bounds, `truncated` above 10,000 |
| `GET /admin/zones?q=&species=&sort=&page=&page_size=` | paged zone list with score/report summaries |
| `GET /admin/zones/{id}` | zone facts, geometry, scores + explanations, species fit, reports, visits, jobs |
| `GET /admin/jobs?status=&type=&page=&page_size=` | paged jobs + status counts, worker/lease/heartbeat, recovery and stuck state |
| `POST /admin/jobs/{id}/retry` | `202` with the new or already-queued job |
| `GET /admin/reports?species=&zone_id=&report_id=&min_rating=&max_rating=&max_trust=&days=&visibility=&sort=&page=&page_size=` | paged reports with reporter trust, triage filters and visible/hidden/flagged visibility; `report_id` powers audit deep links |
| `POST /admin/reports/{id}/verdict` | hide or restore a report (`{ "verdict": "hide" \| "restore", "reason": "…" }`), audited; queues score and analytics refreshes when visibility changes |
| `GET /admin/users?q=&role=&page=&page_size=` | paged accounts with trust and activity counts |
| `GET /admin/users/{id}` | account facts, active sessions, recent reports, visits and audit |
| `POST /admin/users/{id}/revoke-sessions` | revoke active refresh tokens (body `{ "reason": "…" }`), audited |
| `PATCH /admin/users/{id}/role` | changed role (body `{ "role": "picker" \| "buyer" \| "admin" }`) |
| `GET /admin/analytics?days=7\|30\|90` | daily series, species coverage, score distribution, top zones |
| `GET /admin/audit?q=&target_type=&target_id=&days=&actor=&action=&request_id=&outcome=&page=&page_size=` | paged audit entries with actor email, reason, outcome and before/after evidence; exact `target_id` filters one report's visibility history (`target_type=report`) |
| `POST /admin/scores/recompute` | existing: `202` with `job_id`, `deduplicated` |

Example — `GET /admin/overview`:

```json
{
  "generated_at": "2026-11-22T10:00:00.000Z",
  "zones": { "total": 3500, "scored": 3400, "score_rows": 13600, "coverage_pct": 97.1,
             "latest_score_at": "2026-11-22T05:02:11.000Z", "stale_scores": 0 },
  "users": { "total": 42, "pickers": 40, "admins": 2, "buyers": 0, "new_last_7d": 5 },
  "reports": { "total": 120, "last_24h": 4, "last_7d": 30 },
  "visits": { "total": 88, "accepted": 84, "rejected": 4, "last_24h": 3, "last_7d": 20 },
  "jobs": { "queued": 1, "running": 0, "done": 310, "failed": 2, "done_7d": 40,
            "failed_7d": 2, "oldest_queued_at": "2026-11-22T09:55:00.000Z", "overdue": 0 },
  "species": [ { "code": "bilberry", "name_en": "Bilberry", "colour": "#5b4a9e" } ],
  "recent_activity": [ { "id": 9, "action": "scores.recompute", "target_type": "scores",
                         "target_id": null, "actor_email": "admin@example.com",
                         "created_at": "2026-11-22T09:50:00.000Z" } ]
}
```

Example — `PATCH /admin/users/{id}/role` answers `{ "id": "…", "email": "…", "role": "admin" }`.
Changing one's own role away from `admin` returns `409 SELF_DEMOTION_NOT_ALLOWED`.

The full contract is [`picky-server/docs/openapi/admin.yaml`](../../picky-server/docs/openapi/admin.yaml)
and is merged into Swagger UI at `/docs`.

## 5. Data model

The audit table was added by `picky-server/migrations/0010_admin_audit.sql` and extended by
`0011_audit_integrity.sql`. No existing business table is altered, so the ingest, scoring and app
paths are untouched. The effective shape after `0011` is:

```sql
CREATE TABLE audit_log (
  id bigserial PRIMARY KEY,
  actor_id uuid REFERENCES users(id),
  action text NOT NULL,             -- e.g. scores.recompute, job.retry, user.role
  target_type text NOT NULL,        -- scores | job | user | report | operations
  target_id text,
  detail jsonb NOT NULL DEFAULT '{}',
  reason text,                      -- operator-supplied justification, where required
  before_data jsonb,                -- state before the mutation; null when there was none
  after_data jsonb,                 -- state after the mutation; null for a refusal
  outcome text NOT NULL DEFAULT 'success' CHECK (outcome IN ('success', 'failure')),
  ip inet,
  user_agent text,
  request_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_created_ix ON audit_log (created_at DESC);
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
```

- **Append-only:** `0011` installs a `BEFORE UPDATE OR DELETE` trigger on `audit_log` that raises
  an exception. Application code cannot rewrite or remove evidence. `TRUNCATE` remains an
  owner-only schema/test operation; an authenticated API request cannot issue it.
- **Who writes success:** `AdminService`, inside the same transaction as the mutation it records.
  A failed mutation rolls back both the change and its audit row.
- **Who writes refusals:** `ApiExceptionFilter` records `403`/`409` attempts under `/admin/` after
  the guard or service rejects them. These have no `before_data`/`after_data` because no mutation
  occurred; the actor, action, target, supplied reason, request id, IP and user agent are kept.
- **Required reasons:** role changes and session revocation reject a missing reason before any
  write. Retry and recompute have no operator reason and record `NULL`.
- **Who reads:** admin routes only. The actor's email is joined on read (never snapshotted), so
  the log does not duplicate personal data. Accounts are soft-deleted (`deleted_at`), so the
  actor id remains resolvable without rewriting the append-only row.
- **Retention:** the audit row contains ids and operator actions, not picker positions. It follows
  the 12-month retention decision (ADR-055). Retention is an explicit owner operation that
  disables the append-only trigger; the normal application path cannot delete rows.

The `jobs` table gains `worker_id`, `heartbeat_at`, `lease_expires_at`, `recovered_at` and
`recovery_count` in `0009_job_leases.sql`. The worker-facing claim, heartbeat, completion, failure
and reaping functions and their exact semantics are in
[`picky-server/docs/contracts/job-types.md`](../../picky-server/docs/contracts/job-types.md).

## 6. Logic

- **Coverage** = zones with at least one current score ÷ all zones, one decimal.
- **Freshness** = newest `zone_scores_current.computed_at`, plus the count of score rows older
  than 24 h.
- **Queue depth** = count of `jobs` per status; "overdue" = queued and `run_at` older than 15
  minutes. "Stuck" = running with no heartbeat in 2 minutes or an expired lease. A claimed job
  has a 5-minute lease; the worker heartbeats every 30 seconds and `claim_job()` reaps expired
  claims before taking the next row. The worker's own schedule owns the run time; the panel only
  reports it.
- **Operations health** is computed by the API, not the browser. Coverage is checked per
  species (≥95% ok, ≥80% warn); freshness uses the oldest species' newest current score (≤26 h
  ok, ≤48 h warn); queue age warns at 1–4 overdue jobs and fails at 5+. Queue leases fail on any
  expired lease and warn when a live lease has no heartbeat in 2 minutes. Stale score rows (>5%),
  duplicate reports (same reporter, zone, species and UTC day in 7 days), missing
  `explanation.model_version` and out-of-range numeric values are also checked. Every check
  names an owner, a threshold and a runbook. Ingest runs are checked only when `ingest_runs` is
  installed.
- **Operations alerting** is opt-in (`OPS_ALERTS_ENABLED`) and pushes the same health snapshot
  to `OPS_ALERTS_WEBHOOK_URL` on every job-runner tick. Warn/fail checks are delivered with a
  cooldown (`OPS_ALERTS_COOLDOWN_MINUTES`) so an unchanged status is not repeated; a status
  change escalates immediately and a return to ok sends one recovery. The payload is structured
  JSON or Slack text (`OPS_ALERTS_WEBHOOK_FORMAT`). `ops_alert_state` stores the last notified
  status so a restart does not repeat it, and every delivery attempt is written to `audit_log`
  as `ops.alert` / `ops.alert.recovery` with the check id, status and delivery outcome. The
  webhook URL is server configuration and is never written to the audit log or the browser.
  Evaluation runs on every job-runner tick; the deployed schedule is the daily Vercel cron, so
  tighten it (or call `/api/v1/internal/jobs/run`) where faster detection is needed.
- **Recompute** keeps the existing dedupe keys (`recompute_all`, `recompute:<zone>`), so repeated
  clicks do not queue a flood.
- **Retry** uses `retry:<job id>` as its dedupe key and only accepts `done` or `failed` jobs.
- **Report visibility** adds or removes the `admin_hidden` flag in one transaction with the
  audit row and, when the report crosses between visible and hidden, a deduplicated
  `recompute_zone_score` job plus a `refresh_analytics` job. Other moderation flags are preserved,
  so restoring the admin flag does not make a report public while another flag remains. Trust is
  never written.
- **Role change** refuses to remove the acting admin's own admin role; every other change is
  allowed and audited. The database's `role` CHECK remains the final constraint.
- **Analytics** fills missing days with zero in the API, so the chart does not invent gaps.

## 7. Screens and states

| Route | Screen | What it shows |
|-------|--------|---------------|
| `/sign-in` | Sign in | email + password, role check, API origin, error state |
| `/` | Overview | coverage, freshness, volumes, queue, quick actions, recent audit |
| `/operations` | Operations | server-side health checks with per-species detail, runbook/evidence links, recent alert deliveries with transition and delivery outcome, unavailable capabilities and running jobs |
| `/map` | Map | every spot on an OpenStreetMap basemap, coloured by best score, species filter, click-through to the zone |
| `/zones` | Zones | search, species filter, sort, pagination |
| `/zones/:id` | Zone detail | facts, geometry summary, scores + explanation, history chart, species fit, reports, visits, jobs |
| `/jobs` | Queue | status counts, filters, live refresh, retry |
| `/moderation` (`/reports` redirects) | Moderation | triage and visibility filters, reporter trust, detail drawer, visibility history with actor/reason/flags, reason-required hide/restore |
| `/users` | Accounts | search, role, trust, activity, role change, account links |
| `/users/:id` | Account detail | identity, trust, sessions, reports, visits, audit, reason-required session revoke |
| `/analytics` | Analytics | daily trends, species coverage, score distribution, top zones |
| `/lab` | Feature lab | request console, presets, recompute/retry actions, environment |
| `/audit` | Audit log | searchable who/action/target/request id, report visibility transitions with actor/reason/flags, before/after detail, target links back to reports |

Every data screen has loading, empty, error (with request id and retry), permission-denied and
"API not available" states; no screen shows demo or placeholder data in place of an API answer. A session that is not `admin` sees the sign-in screen with the reason, never a blank
shell. Layout: a fixed left rail, a sticky top bar, and one scrolling content column; below
900 px the rail becomes a horizontal nav. Colour is never the only signal — every score, status
and role carries a text label as well as a colour.

## 8. Privacy and security

- **ADR-012:** privileged capability lives here, not in the field app; this client carries the
  privileged token and nothing else privileged is shipped to phones.
- **Tokens:** the access token stays in memory; the refresh token is in `sessionStorage`, which
  is tab-scoped and cleared when the tab closes. `localStorage` is not used. A production
  hardening step is an `HttpOnly` refresh cookie, which needs an API change and an ADR.
- **No secrets in the bundle.** Only the public API origin is compiled in. No database URL, no
  service key, no JWT secret.
- **Authorisation is server-side.** `@Roles('admin')` on the whole controller; the client is a
  convenience, not a control.
- **PII:** emails and nicknames appear on admin screens only. Reports are shown with the
  reporter's trust band, never their position history. No GPS track exists server-side (ADR-010).
- **Audit:** every privileged mutation records the request id, reason, before/after state and
  outcome; refused `403`/`409` attempts are recorded too. Audit rows are append-only at the
  database level. Detail is limited to ids, roles, counts and statuses — no tokens, secrets or
  GPS.
- **Transport:** HTTPS only in deployment. `picky-server` accepts browser calls only from the
  origins in `CORS_ORIGINS`; a wildcard is rejected. The default list is localhost-only, so a
  deployed console adds its origin explicitly (the production console is
  `https://admin-gray-three-78.vercel.app`).
- **Throttling:** admin mutations inherit the API's throttler and the tighter per-route limits on
  sign-in and recompute.

## 9. Build plan

| Phase | Deliverable | State |
|-------|-------------|-------|
| 0 | This plan; branch `feature/salman/admin-panel` | ✅ |
| 1 | `audit_log` migration, integrity migration and audit writer | ✅ this branch |
| 2 | Admin read API: overview, zones, jobs, reports, users, analytics, audit | ✅ this branch |
| 3 | Admin mutations: role change, job retry, recompute + audit | ✅ this branch |
| 4 | SPA foundation: Vite/React/TS, auth, shell, design tokens | ✅ this branch |
| 5 | Screens: overview, zones, zone detail, jobs, reports, users, analytics, lab, audit | ✅ this branch |
| 6 | OpenAPI contract, e2e authorisation tests, build/typecheck | ✅ this branch |
| 6b | Testcontainers PostGIS integration suite and generated admin types | ✅ this branch |
| 6c | Job lease/heartbeat/reaper contract and admin lease evidence | ✅ this branch |
| 6d | Security headers + CSP for the static host; admin unit tests and server e2e gated in CI; route smoke against a seeded database | ✅ `feature/salman/admin-completion` |
| 6e | Staging verification kit: deterministic edge-case fixtures, scripted smoke over every route, evidence pack; local run green | ✅ `feat/salman/ops-alerts` (staging execution in phase 7) |
| 7 | Run against staging with pilot data; role/audit/retry checks; Vercel project + CORS allow-list | ⬜ operational check (needs staging access) |
| 8a | Report visibility: hide/restore with audit, public-read exclusion, score and analytics refresh | ✅ this branch |
| 8b | Zone geometry authoring, trust-rule editor, 6.5 validation verdicts, media review | ⬜ blocked on ADR-009/6.5 and missing media bytes |
| 8c | Operations alerting: configurable webhook for warn/fail checks with cooldown, escalation, recovery and audit evidence | ✅ `feat/salman/ops-alerts` |
| 8d | Report visibility history in moderation and audit, with report targets and audit deep links | ✅ this branch |

The panel is deliberately built against the tables that exist. Report visibility uses the
existing flags column; trust edits remain read-only and labelled with the feature that owns
them, rather than guessed into existence.

## 10. Testing

- **API integration (Testcontainers):** `npm run test:e2e` starts a pinned PostGIS container,
  applies the test baseline and every API migration, and covers anonymous `401`, picker `403`
  and admin success for every admin route; no-store headers and foreign-origin CORS; moderation
  filter reads; report hide/restore (public disappearance, audit, recompute job, conflict and
  trust non-mutation); session revocation (active/expired/already-revoked tokens, audit, idempotence);
  failed/running/queued/missing job retry paths; worker claim/heartbeat/complete fencing and
  stale-lease recovery; role and session reasons; explicit before/after evidence; recorded
  `403`/`409` attempts; and the append-only trigger. The container is the only database the
  integration tests touch.
- **Contract:** `npm run openapi:types` regenerates `admin/src/api/schema.d.ts` from
  `picky-server/docs/openapi/admin.yaml`; `npm run openapi:check` fails when the committed
types drift, and the admin workflow runs it. New endpoints use the generated aliases. Existing
hand-written types remain where the contract still says `additionalProperties: true`.
- **Query review:** every filter is parameterised; sort columns are chosen from a fixed map, never
  from the request string.
- **Frontend:** `tsc --noEmit`, ESLint, Vitest/Testing Library and `vite build` gate the branch.
  Server tests cover the operations-health builder, thresholds and SQL availability path;
  `ops-alerts.service.spec.ts` covers the alert threshold, cooldown, escalation, recovery,
  Slack payload and failed-delivery audit, and the runner spec proves a webhook failure cannot
  fail the queue run. Vitest covers the operations alert card (including empty and error states)
  and the audit target filter for `operations`. Frontend tests cover the privileged-action/drawer
  primitives.
- **Deploy provenance:** `admin/src/lib/environment.ts` resolves the environment from the API
  origin (loopback/private hosts are local, staging/preview hosts are staging, anything else is
  production). `AppShell` shows the environment, the build SHA injected by `vite.config.ts`
  (Vercel/GitHub commit or local git fallback) and the API version from `GET /health`.
  `ActionDialog` requires the operator to type `production` for privileged production mutations
  (report hide, role and session changes, job retry, analytics refresh, score recompute and raw
  mutating Feature-lab requests). The API enforces the same rule server-side: production
  mutations must carry `X-Admin-Production-Confirmation: production` or return
  `403 PRODUCTION_CONFIRMATION_REQUIRED`; report restore is exempt. Unit tests cover origin
  classification, typed confirmation, the server guard and the raw Feature-lab request; the
  local smoke confirms the shell renders the provenance and the health version. `GET /health`
  also reports `build_sha` and the applied `pgmigrations` ledger (`installed`, `applied`, `latest`),
  and the shell shows an API skew notice only when the API reports no build SHA, no migration
  ledger, or a database behind this console's newest migration (a different build, or an ahead
  database, is normal because the two deploy separately).
  `npm run verify:surface` (also run by the post-deploy smoke) fails when the deployed `/docs-json`
  lacks an admin route, query parameter or documented response field from `admin.yaml`. The smoke
  also probes `GET /admin/operations/alerts`, `POST /admin/reports/:id/verdict` and
  `PATCH /admin/users/:id/trust` without credentials and requires `401`, so a route that exists
  only in the bundled contract fails the check instead of passing on `/docs-json` alone.
- **Report visibility history:** `GET /admin/audit?target_type=report&target_id=<report>` returns the
  verdict trail (newest first), including actor email, reason and `before_data`/`after_data` flags.
  The moderation drawer renders it, and the audit screen renders the same actor/reason/flags in a
  visibility card while linking a `report` target to `/moderation?report_id=<report>`.
  `GET /admin/reports?report_id=<report>` makes that deep link exact. Server e2e covers exact
  target filters and the history shape; Vitest covers the drawer, audit target link and rendering.
- **Staging verification kit:** `picky-server/scripts/seed-admin-verification.ts` loads
  idempotent edge-case fixtures (visible, hidden and duplicate reports, a stale score, a failed
  job, an expired lease, an overdue queued job and a soft-deleted account) and prints a manifest.
  `admin/verification/smoke.mjs` signs in as an admin and a picker, visits every route in §7
  including the `/reports` redirect and the wildcard, checks anonymous `401`/picker `403` on every
  admin read, and checks the fixtures through both the API and the UI. It writes `summary.md`,
  `results.json`, the fixture manifest and screenshots under
  `admin/verification/evidence/runs/<timestamp>/`; credentials and tokens are redacted. The
  loader refuses production and creates no passwords. `npm run verify:test` covers the route,
  config and evidence logic; the server fixture loader has a Testcontainers integration test.
  Run instructions are in `admin/verification/README.md`. Last local run (29 Nov 2026): the
  production build against the local API and `picky_verify` — 15/15 routes, 13 admin read
  authorization checks, 4 edge-case UI checks and 5 fixture checks passed with no console
  errors (E5.10). Staging execution remains phase 7.
- **Not yet covered:** moderation verdicts that rewrite trust (6.5 has not frozen the rule) and
  media review. The suite covers report visibility, lease/reaper/stale-ack at the SQL contract
  boundary; the Python worker itself is not in this repository.
- **Data checks:** after `seed-dev-scores`, the overview's coverage should equal the seed's
  zone × species coverage; when local report rows are loaded, the reports screen and counters
  should match their count.

## 11. Risks and open questions

| Risk | Impact | Mitigation |
|------|--------|------------|
| A new console origin is missing from `CORS_ORIGINS` | The browser blocks the panel | The API lists only explicit origins; add the deployed console origin (`https://admin-gray-three-78.vercel.app` today) to the environment and redeploy |
| Refresh token in `sessionStorage` is XSS-reachable | Token theft through a future XSS | Strict CSP and `frame-ancestors 'none'` in `admin/vercel.json` (no `unsafe-inline`), no third-party scripts, `HttpOnly` cookie later |
| Admin queries scan large tables (`reports`, `jobs`) | Slow panel on a big pilot | Indexes exist for zone/time paths; add `created_at` indexes if p95 > 500 ms |
| Report visibility is a flag, not a trust verdict | Hiding a report leaves existing trust unchanged | Deliberate: 6.5 owns trust validation and ADR-009 requires a versioned rule. The UI labels the action visibility-only and the API never writes `user_trust`. |
| The Python worker is not in this repository | A worker deployed without the lease contract can strand a `running` job | `0009` provides tested SQL functions; `docs/contracts/job-types.md` is the coordinated contract, and the worker must adopt it with the migration |
| Trust scores are read-only | No manual trust overrides | Deliberate: ADR-009 requires a versioned rule and an explanation; a free-number editor would violate it |
| Panel and app drift on vocabulary | Two names for one concept | Both link to CONTEXT.md's glossary; domain terms are copied, not re-invented |
| No SSO or finer roles | One stolen admin session is broad | Audit log, short access token, 5/min sign-in throttle; viewer/operator roles next |

**Open questions**

1. Should the admin panel share the picker's login origin, or get its own OIDC client? — Hassan.
2. Does the course demo need zone drawing before 17 Dec, or is recompute + inspection enough? —
   Sayeem.
3. Which static host: Vercel beside the API, or the team VM behind Caddy? — Sabih.
4. Is a 12-month audit retention enough for the course report? — Sayeem.
