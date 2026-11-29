# Remaining work after the feedback, analytics and media backend update

**Context:** the backend update (picky-server `b0273fa`, `c09d253`) replaced the report contract,
added analytics and photo analysis, and removed the marketplace and picker-feed modules. The
integration so far is in open PRs; this plan is everything after them, in the order to do it.

## Rules for every task

- **One task, one branch, one PR.** Branch from `main` after the PRs it depends on are merged.
  Branch names are given per task.
- **Test first.** Write the failing test, run it and see it fail for the right reason, then write
  the smallest change that passes. Refactor only when green.
- **Commit at each green step.** Every commit passes `npm run verify` in `app/` (format,
  typecheck, lint, tests) or `npm test` in `admin/` / `picky-server/`. No commit with a red test.
- **Check before the PR:** the full suite, a merge check against other open PRs, and the change
  seen in the running app when it changes a screen.
- **Done** means: merged, and the "Done when" line below is true.

## Step 0 — merge what is already open (no new code)

Merge in this order, because some PRs are stacked:

| Order | PR  | What                                                   | Stacked on |
| ----- | --- | ------------------------------------------------------ | ---------- |
| 1     | #68 | Read report amounts with their unit; no "0 min" rows   | `main`     |
| 2     | #69 | Send feedback on the new contract, in litres           | `main`     |
| 3     | #70 | Send visit feedback to `/visits/{id}/feedback`         | #69        |
| 4     | #71 | Analytics API adapter                                  | `main`     |
| 5     | #74 | Analytics cards on the season and zone report screens  | #71        |
| 6     | #72 | Photo analysis API adapter                             | `main`     |
| 7     | #73 | Integration plan table                                 | `main`     |
| 8     | #75 | Zone list empty message names the place                | `main`     |

Five of these PRs add the same `expo.install.exclude` block to `app/package.json`. Git merges
identical additions cleanly, so one block remains; check after the last merge that it is there
once.

## Task order

| #   | Task                                                    | Where       | Why this position                                |
| --- | ------------------------------------------------------- | ----------- | ------------------------------------------------ |
| 1   | Hide the marketplace                                    | app         | Broken for users today                           |
| 2   | Keep feedback when a visit is not accepted              | app         | Silently loses a picker's feedback               |
| 3   | Season totals count litres                              | backend+app | Season card shows 0 for every new report         |
| 4   | Offline reports keep their own time                     | backend+app | Reports queued offline get the wrong date        |
| 5   | ML health card                                          | admin       | Small; operators can't see the ML service        |
| 6   | Refresh analytics button                                | admin       | Small; follows task 5's pattern                  |
| 7   | Photo capture on the feedback screen                    | app         | Largest feature; needs tasks 2 and 4 settled     |
| 8   | Daily analytics chart                                   | app         | Needs a design first                             |
| 9   | Decide `/species` and `/auth/verify-email`; fix the doc | app docs    | A decision, then small                           |
| 10  | Developer setup fixes (Expo drift first)                | repo        | CI on `main` fails until the Expo drift is fixed |
| 11  | Finnish copy review                                     | people      | Needs a native speaker, not code                 |

---

## Task 1 — Hide the marketplace

**Branch:** `fix/salman/hide-marketplace`
**Problem:** the backend removed every `/market/*` endpoint. The four `src/app/marketplace*.tsx`
routes still call them, so every marketplace screen fails, and Privacy settings links there.

**Approach:** stop offering it, without deleting the feature, until the team decides its future.
`PrivacySettingsScreen` already draws its marketplace row only when `onOpenMarketplace` is
passed, so the route stops passing it. A deep link to `/marketplace*` lands on a plain
"not available" message instead of a failing screen.

**TDD steps**

1. **Red:** a route test, following `src/features/visits/components/__tests__/active-visit-route.test.tsx`
   (import the route's default export, mock `expo-router`): rendering
   `src/app/(app)/privacy-settings.tsx` shows no `privacy-marketplace-row`. The screen already
   hides the row without `onOpenMarketplace` (tested in `privacy-settings-screen.test.tsx`).
   **Green:** remove `onOpenMarketplace` from the route.
   Commit: `fix(app): stop linking to the marketplace from privacy settings`
2. **Red:** rendering each `src/app/marketplace*.tsx` route shows the "not available" message
   and never calls the market API (pass a spy that must not be called).
   **Green:** each route renders a shared `MarketplaceUnavailable` message instead of its screen.
   Commit: `fix(app): show the marketplace as unavailable instead of failing`
3. `src/config/__tests__/screen-inventory.test.ts` checks every route against
   `docs/design-source.md`, so update the marketplace rows' status there in the same PR, and add
   a line to `docs/plans/api-integration-plan.md` on why.
   Commit: `docs(app): record that the marketplace is paused`

**Done when:** no screen in the app calls `/market/*`, and Privacy settings has no marketplace row.
**Open question for the team:** is the marketplace coming back, and on which service?

---

## Task 2 — Keep feedback when a visit is not accepted

**Branch:** `fix/salman/feedback-ineligible-visit`
**Depends on:** #70 merged.
**Problem:** `POST /visits/{id}/feedback` answers `422 VISIT_NOT_ELIGIBLE` when the server
rejected the visit (too short, out of zone, …). The app treats every 422 as "refused for good"
and deletes the report from the queue, so the picker's rating is lost.

**Approach:** in `ReportsApi.send`, when the visit endpoint answers `422` with code
`VISIT_NOT_ELIGIBLE`, send the same rating once to `POST /reports` with the report's `zone_id`
and the **same** `submission_id`. The first attempt stored nothing, so idempotency holds.

**TDD steps** (all in `src/services/reports/__tests__/reports-api.test.ts`)

1. **Red:** the visit endpoint answers 422 `VISIT_NOT_ELIGIBLE` → a second request goes to
   `/reports` with `zone_id` and the same `submission_id`, and `send` returns `recorded`.
   **Green:** add the fallback.
   Commit: `fix(app): send feedback for an ineligible visit as zone feedback`
2. **Red:** the fallback itself fails with a 5xx → `send` returns `retry` (the report stays queued).
   **Red:** a 422 with any other code → `refused`, and no second request.
   **Green:** adjust if needed.
   Commit: `test(app): cover the ineligible-visit fallback's failures`
3. **Red:** `404 VISIT_NOT_FOUND` (visit not synced yet) still returns `retry`, with no fallback.
   This guards today's behaviour; it should pass at once. Prove it guards by breaking it briefly.
   Commit: `test(app): keep retrying feedback for a visit not synced yet`

**Done when:** no rating is dropped because its visit was rejected.

---

## Task 3 — Season totals count litres

**Branch (backend):** `fix/<teammate>/season-litres` — owned by the backend developer.
**Branch (app):** `feat/salman/season-litres`
**Problem:** `ReportsService.season` in `picky-server/src/reports/reports.service.ts` adds up only
`amount_kg`. New feedback stores only `amount_l`, so the season's harvest stays at 0 kg. Seen in
the running app: a picker who reported 3.5 L had "0 kg" on the season card.

**Backend part** (to agree with the backend developer first):

1. **Red:** e2e test: a picker with two `amount_l` reports gets them in `/me/season`.
   Suggested contract: add `harvested_l`, `l_per_hour`, and a `litres` field on
   `harvest_by_report`, keeping the kg fields for old reports. Update `feeds.yaml`.
2. **Green:** sum `amount_l` alongside `amount_kg`.

**App part** (after the backend is deployed):

1. **Red:** `parseSeason` reads `harvested_l` and per-report litres
   (`src/services/reports/__tests__/reports-api.test.ts`).
   Commit: `feat(app): read the season's harvest in litres`
2. **Red:** the season card shows litres when the season has litre reports; old kg-only seasons
   still show kg (`season-insights-screen.test.tsx`, `localized-copy.test.tsx`).
   Commit: `feat(app): show the season harvest in litres`
3. Check it in the running app with a picker who has litre reports.

**Done when:** a picker's season card shows the litres they reported.

---

## Task 4 — Offline reports keep their own time

**Branch (backend):** `fix/<teammate>/report-recorded-at`
**Branch (app):** `fix/salman/send-recorded-at`
**Problem:** the new feedback DTOs reject `recorded_at` (`forbidNonWhitelisted`), and the server
stamps `now()`. A report queued offline on Monday and sent on Tuesday is dated Tuesday.

**Backend part:**

1. **Red:** e2e test: a submission with `recorded_at` an hour ago is stored with that time.
   **Red:** a `recorded_at` in the future, or older than `REPORT_WINDOW_DAYS`, is refused with 422.
2. **Green:** add optional `recorded_at` to `FeedbackSubmissionDto` and use it in the insert.
   Update `feedback.yaml`.

**App part** (after deployment):

1. **Red:** `send` includes `recorded_at` from the queued report, on both endpoints.
   **Green:** add it to both bodies.
   Commit: `fix(app): send when the report was recorded`

**Done when:** a report sent late shows the day it was made.

---

## Task 5 — ML health card (admin)

**Branch:** `feat/salman/admin-ml-health`
**Endpoint:** `GET /admin/ml/health` → `{ status: 'ok', models: { detector, zone_grid, yield,
score_rules } }`, or 503 when the ML service is down or cold. It uses a long timeout because it
can wake the service.

**Approach:** a card on `admin/src/pages/OperationsPage.tsx` with a "Check ML service" button.
It is not polled, because each call can wake the service and is slow.

**TDD steps** (vitest + Testing Library; `admin/src/test/setup.ts`)

1. **Red:** `admin/src/lib/__tests__/mlHealth.test.ts`: a parser that reads the response, and
   refuses a body without all four model versions.
   Commit: `feat(admin): read the ML service's health`
2. **Red:** `admin/src/components/__tests__/MlHealthCard.test.tsx`:
   - before a check: the button only
   - while checking: a "waking the service, this can take a minute" note
   - ok: the four model versions
   - 503: "The ML service is unavailable" with the request id
   **Green:** add `MlHealthCard` and the call through the admin API client.
   Commit: `feat(admin): show the ML service's health on demand`
3. **Green:** place the card on the Operations page; regenerate `admin/src/api/schema.d.ts` if
   the types are missing.
   Commit: `feat(admin): add the ML health card to operations`
4. Check it in the running console against a local API (`ML_MODE=mock`).

**Done when:** an operator can check the ML service and see its model versions.

---

## Task 6 — Refresh analytics button (admin)

**Branch:** `feat/salman/admin-analytics-refresh`
**Endpoint:** `POST /admin/analytics/refresh` → `202` with the queued job; repeated requests are
deduplicated while a job is queued, and audited.

**TDD steps**

1. **Red:** `AnalyticsPage` test: pressing "Refresh analytics" opens the existing
   `ConfirmDialog` (the action is audited, so the operator confirms it).
2. **Red:** confirming sends the POST once and shows "Refresh queued" with the job id; a second
   press while queued shows the same job (the server deduplicates).
3. **Red:** a failure shows the error with its request id.
   **Green:** add the button, dialog and call.
   Commit: `feat(admin): queue an analytics refresh from the analytics page`
4. Check it in the running console; the job should appear on the Jobs page.

**Done when:** an operator can queue a refresh and see it on the Jobs page.

---

## Task 7 — Photo capture on the feedback screen

**Branch:** `feat/salman/feedback-photo` (split into several PRs if it grows; see below)
**Depends on:** #72 merged; tasks 2 and 4 settled.
**Endpoint:** `POST /media/analyze?submission_id=…` with an `Idempotency-Key` (the photo's own
id) and a multipart `photo`. The server keeps only counts and metadata, never the image.
Limits: 4 MB per photo (`MAX_PHOTO_BYTES`), 5 photos per submission, and the server's own advice
is "resize to about 1280 px JPEG".

**Decisions to make before coding** (they change the tests):

- **Online only at first?** Recommended. Analysis is synchronous, so a photo needs a connection.
  Queuing photos offline means storing images on the phone, which needs AGENTS.md §11's four
  answers (who reads it, copy, correction, deletion). Do that later as its own task.
- **Library:** `expo-image-picker` (camera and gallery) plus `expo-image-manipulator` (resize to
  1280 px, JPEG). Both need adding with `npx expo install`, and the camera permission text needs
  Finnish and English copy.
- **What the picker sees:** the detected counts ("12 bilberries"), as a hint only. The rating
  stays the picker's own.

**Split into PRs, each test-first:**

1. **`feat/salman/photo-prepare`:** a pure `preparePhoto` service: resize to at most 1280 px,
   JPEG, and refuse over 4 MB. Test it with an injected manipulator.
   Commit: `feat(app): prepare a feedback photo for upload`
2. **`feat/salman/photo-analyze-hook`:** `useAnalyzePhoto(submissionId)`, which builds the
   multipart form, generates a fresh photo id (UUID) per photo, and calls `appMediaApi.analyze`.
   Tests cover: success → counts; 413 → "photo too large"; 503 → "analysis unavailable, your
   report is still saved"; offline → "needs a connection"; a retry reuses the same photo id.
   Commit: `feat(app): analyze a feedback photo`
3. **`feat/salman/photo-feedback-ui`:** an "Add a photo (optional)" control on
   `post-visit-feedback-screen.tsx` (255 lines; put the control in its own component). Tests:
   the report saves without a photo; with one, the counts show; a failed analysis never blocks
   saving; at most 5 photos. The permission prompt's copy goes in both languages.
   Commit: `feat(app): add an optional photo to post-visit feedback`
4. Check it in the running app with the local API in `ML_MODE=mock`, then on a real device for
   the camera.

**Done when:** a picker can add a photo, see what was detected, and still save without one.

---

## Task 8 — Daily analytics chart

**Branch:** `feat/salman/analytics-daily-chart`
**Depends on:** #74 merged, and a design for the chart.
**Data:** `daily[]` in both analytics responses. Zone days can be `null` (hidden for privacy), and
a null day must be drawn as "hidden", never as zero.

**TDD steps**

1. **Red:** a pure `dailyBars(daily)` helper: bar heights scaled to the window's maximum, with
   null days marked hidden (`src/features/discover/domain/__tests__/analytics-insights.test.ts`).
2. **Red:** the chart component draws one bar per day, labels the first and last date, and
   gives hidden days a distinct style and an accessible label.
3. **Green:** add it to both analytics cards.
   Commits: one per step.

**Done when:** both cards show the last 30 days as bars, with hidden days marked as hidden.

---

## Task 9 — Decide `/species` and `/auth/verify-email`, and correct the old plan

**Branch:** `docs/salman/endpoint-decisions`
**Finding:** `docs/plans/api-integration-plan.md` marks `GET /species` and
`POST /auth/verify-email` as done, but no code in the app calls either. The app uses its own
species list, and the verification screen was retired. `/zones/near` is correctly server-only
(the no-live-coordinate rule).

**Steps**

1. Decide with the team: keep the app's own species list (simpler, works offline) or read
   `/species`; and whether email verification is required anywhere.
2. Write the decision as an ADR in `docs/adr/` and correct the plan's table.
   Commit: `docs(app): record the species and email verification decisions`
3. If either endpoint is adopted, it becomes its own test-first task, written like the ones
   above.

---

## Task 10 — Developer setup fixes

Each is a small PR of its own.

1. **Expo package drift** — `chore/salman/expo-sdk-patch-update`. Do this one first.
   CI's `expo-doctor` step fails on `main`, because Expo published newer SDK 58 versions than the
   lockfile pins (`expo` 58.0.26 → ~58.1.0, plus patch bumps for `expo-crypto`,
   `expo-dev-client`, `expo-location`, `expo-network`, `expo-notifications`, `expo-router`,
   `expo-splash-screen` and `jest-expo`). The open PRs pass only because they add an
   `expo.install.exclude` list for exactly these packages, which also hides any future drift.
   Fix: run `npx expo install --fix` in `app/`, delete the `expo.install.exclude` block, and run
   `npm run verify`, `npm run doctor` and the native bundle export. Check the app starts on web
   and on a device build.
   **Done when:** `expo-doctor` passes with no exclude list.
2. **Postgres image** — `fix/salman/postgres-image`.
   `docker/postgres/Dockerfile` fails because `postgis/postgis:17-3.5` points apt at the
   `bullseye-pgdg` repo, which PostgreSQL moved to `apt-archive.postgresql.org`. It also has no
   arm64 build. Fix: rewrite the apt source to the archive before `apt-get update`, and set
   `platform: linux/amd64` in `docker-compose.dev.yml` (or use a multi-arch base). Test:
   `docker compose -f docker-compose.dev.yml build db` succeeds, and `CREATE EXTENSION h3` works.
   This fix was proven locally during the analytics check.
3. **Web dev error "Cannot manually set color scheme"** — `fix/salman/web-dark-mode`.
   NativeWind runs in `media` dark mode (`app/tailwind.config.js` sets no `darkMode`), but
   something sets the scheme by hand on web. Diagnose first: find the caller, write a failing
   test or reproduction, then either set `darkMode: 'class'` or stop the manual set on web. Check
   the theme toggle still works on web and native.
4. **Web reload signs you out** — decision first.
   The web session is kept only in memory. Persisting it in browser storage is a security
   trade-off (tokens readable by any script on the page). Decide whether the web build is a dev
   tool only (keep as is, and document it) or a product (then design storage, with tests).

---

## Task 11 — Finnish copy review

No branch until there are corrections. The Finnish strings added in #69, #74 and #75 were
written without a native speaker. List them with the English and the screen they appear on, ask
a native speaker to review, then apply the corrections in one PR
(`fix/salman/finnish-copy-review`), updating the tests that assert Finnish text.
