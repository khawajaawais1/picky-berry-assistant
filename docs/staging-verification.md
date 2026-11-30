# Staging verification runbook

A core feature is **done** when its acceptance criteria pass on staging with pilot data
([CONTRIBUTING.md](../CONTRIBUTING.md) §4). Nothing in the catalogue has been verified that way
yet. This is the checklist for doing it, in order, with a place to write what happened.

Record each result in the **Result** column (`pass`, `fail #issue`, `n/a` with a reason), date it,
and only then change the feature's row in [features/README.md](features/README.md). A failure is
a `fix/<you>/…` task, not a note.

## 0. Before you start

| Need | Check |
|------|-------|
| Deployed API (Vercel) and admin console | `GET <api>/health` returns 200 |
| ML service (Render, **free plan sleeps after ~15 min**) | Call it once and wait for it to wake, or the first photo or score will time out. The `ml-keep-warm` workflow does this every 10 minutes once `ML_SERVICE_URL` is a repository secret |
| Reasoning/push service (Render, also **sleeps**: first call took ~37 s on 2026-11-29) | `GET <render>/health` returns 200; `REASONING_SERVICE_URL` in the keep-warm workflow keeps it awake |
| Supabase database with all `picky-server/migrations` applied | `npm run db:migrate` reports nothing to do |
| **Pilot data**, not the 50-zone stub | `zones` has the pilot area; `zone_scores_current` has a row per zone and species |
| A dedicated picker test account and an admin account | Never use real users |
| Repository secrets for the scheduled workflows | `JOBS_API_BASE_URL`, `JOBS_RUN_TOKEN` (job drain); `BACKUP_*`, `AWS_*` (backup); `SMOKE_*` (smoke); `ML_SERVICE_URL` and `REASONING_SERVICE_URL` (keep-warm) |
| Mail provider if you test password reset | `MAIL_MODE=resend`, `RESEND_API_KEY`, `MAIL_FROM`, and `APP_PUBLIC_URL` set to the API origin (it serves `/reset-password`, ADR 0011) |

Automated checks to run first (each is read-only apart from signing in):

```bash
# API: health, login, zones, personal analytics (needs the smoke runner from PR #110)
cd picky-server && SMOKE_BASE_URL=<api>/api/v1 SMOKE_EMAIL=<picker> SMOKE_PASSWORD=<pw> npm run smoke

# Admin console: every route and the authorization matrix, with an evidence pack
cd admin && npm run verify:smoke        # see admin/verification/README.md for the environment

# Map load: p95 < 300 ms (feature 6.2 A1)
k6 run picky-server/perf/zones.k6.js    # API_BASE_URL, API_TOKEN, SPECIES_CODE, CENTER_LAT, CENTER_LNG
```

## 1. Per-feature checks

Criteria marked *(deep dive)* come from the feature's deep dive. The rest are checks derived from
what the API and app implement, written here because those features have no deep dive; adjust
them with the feature's owner.

### 6.1 Accounts and roles

| # | Check | How | Result |
|---|-------|-----|--------|
| 1 | Register with consent, then sign in; a request without consent is refused (`422 CONSENT_REQUIRED`) | App and `POST /auth/register` | Pass (2026-11-29, deployed API + Simulator): registered the demo picker with consent from the app and signed in; a registration without consent answers `422 CONSENT_REQUIRED`. |
| 2 | A picker token gets `403` on every `/admin/*` route; no token gets `401` *(E5.1, E5.2)* | `admin` smoke authorization matrix | Pass (2026-11-29, deployed API): picker token `403`, no token `401` on the admin routes tried. The full `verify:smoke` matrix was not run. |
| 3 | Refresh rotates the token; sign-out revokes it | `POST /auth/refresh`, `/auth/logout`, reuse the old token | Partly (2026-11-29, deployed API): refresh rotates and the old refresh token answers `401` on reuse. Sign-out revocation was not checked separately. |
| 4 | Forgot password delivers a mail and the link sets a new password; old sessions are revoked | Needs mail configured (see §0) | Blocked: needs mail configured and a deployment that serves `/reset-password` (the deployed build answered `404` on 2026-11-30). |
| 5 | Sign-in is throttled after 5 attempts a minute | Repeat a wrong password | Pass (2026-11-29, deployed API): the sixth wrong password answered `429`. |

### 6.2 Live site map *(deep dive: [6.2-live-site-map.md](features/6.2-live-site-map.md))*

| # | Check | How | Result |
|---|-------|-----|--------|
| A1 | Map under 3 s on 4G; `GET /zones` p95 under 300 ms | Device on a throttled connection; the k6 run above | |
| A2 | Every zone and species has a score | SQL: zones without a `zone_scores_current` row for a species | |
| A3 | Five colour bands, faded low confidence, legend | Eyes on a device | Seen in the iOS Simulator 2026-11-30: legend with five bands (0–19 to 80–100) and “Faded zones have low confidence”. Not checked on a physical device. |
| A4 | Zone sheet shows at least two reasons | Open several zones | Pass in the iOS Simulator 2026-11-30: a zone opened from an alert lists three reasons under “Why this score”. Only one zone was opened. |
| A5 | Species switch under 1 s | Device | |
| A6 | Works offline after one online session | Airplane mode after loading and downloading the snapshot | |
| A7 | Scores update daily, and within 5 minutes of a trusted report | Submit a report, wait for the job drain, re-read the zone | |
| A8 | iOS 16+ and Android 10+ | One device of each | |

### 6.3 GPS visit detection

| # | Check | How | Result |
|---|-------|-----|--------|
| 1 | Arrive, stay, leave in a real zone with the app open produces one accepted visit | Walk it; `GET /visits` | Passed in the iOS Simulator on 2026-11-30 with scripted fixes (not a real walk): one `accepted`, non-manual visit in Ylistönmäki 1, shown in the Visits tab. Still to do on a real phone. |
| 2 | Retrying the same visit does not duplicate it | Resend with the same `Idempotency-Key` | Passed against the deployed API on 2026-11-29 (same key, one visit). |
| 3 | Visits are **foreground only** (no background tracking, ADR-056): confirm the app says so | Privacy settings text | Pass in the iOS Simulator 2026-11-30: Profile reads “Visit tracking while the app is open” and the consent copy says visit timing runs only while the app is open. |
| 4 | An unsent visit survives an app restart and sends when online | Airplane mode, finish a visit, restart, reconnect | |
| 5 | The quick report opens when a tracked visit ends | Finish a visit on the Active visit screen, and again while on another screen | Passed in the iOS Simulator on 2026-11-30. On the Active visit screen the report opens by itself; on any other screen a “How was {zone}?” prompt appears above the tab bar, “Add a report” opens the report for that visit (zone and times correct) and “Not now” clears it. Known limit: the finished visit is held in memory, so the prompt is gone if the app is closed before it is answered. The visit itself is already sent. |

### 6.4 Feedback (rating, amount, photo)

| # | Check | How | Result |
|---|-------|-----|--------|
| 1 | Report with rating and litres saves and appears in `/me/reports` | App | **Fails on the deployed build** (2026-11-30): saved in the app, the report never reached the server because the deployed API answers `422 property recorded_at should not exist` on `/visits/:id/feedback`; the app then dropped it from the queue. The same report through the API appears in `/me/reports`, and `main` accepts `recorded_at` (#82), so this should clear with the redeploy. Retest then. |
| 2 | Resubmitting with the same `submission_id` does not duplicate | API | Pass (2026-11-30, deployed API): the second `POST /reports` answered `200` instead of `201`, and the account's report count did not grow. |
| 3 | A photo is analysed and the count shown; saving without a photo still works | Online | |
| 4 | Feedback for an ineligible visit is kept as zone feedback | Report after a rejected visit | Pass for the server half (2026-11-30, deployed API): feedback on a `too_short` visit answers `422 VISIT_NOT_ELIGIBLE`, and `POST /reports` with the same `submission_id` is then recorded (`201`). The app's fallback is in `reports-api.ts` and covered by its tests; not driven end to end in the app. |
| 5 | A photo taken offline shows "will be checked when you’re back online", is analysed after reconnect, and its file is deleted; removing it or signing out also deletes it | Airplane mode, take a photo, reconnect, `GET /me/reports` evidence | |

### 6.5 Validation and trust weighting

| # | Check | How | Result |
|---|-------|-----|--------|
| 1 | Agreeing reports raise a user's trust; outliers and flagged reports do not move scores | Seed several reports, run the drain, read the zone score | |
| 2 | An admin-hidden report disappears from public reads, scores and analytics, and comes back on restore | Admin moderation page | |
| 3 | An admin sets a user's trust with a reason (≥10 chars); the audit row shows before and after; the zone score recomputes with the new weight (ADR 0012) | Admin user detail, `GET /admin/audit?action=user.trust` | Local ✅ 2026-11-29: editor, audit before/after, and a drained verdict job through the live ML service moved crowberry 40→42 at trust 0→0.05, API and console (`verify:d7`); staging pending |
| 4 | `confirm` raises and `reject` lowers the reporter's trust by 0.05 / 0.10, `reject` hides the report, and a second verdict on the same report is refused | Admin moderation page | Local ✅ 2026-11-29: API and console, including the drained recompute job (`verify:d7`); staging pending |

### 6.6 Yield prediction

| # | Check | How | Result |
|---|-------|-----|--------|
| 1 | The nightly `score_zones_daily` job completes and `analytics_refresh` advances | Admin jobs page | |
| 2 | The live ML service answers (`ML_MODE=live`) and the model beats the phenology baseline on held-out data | Admin ML health card; compare in `ml/` | |
| 3 | A scoring failure shows as a failed job, not a silent gap | Stop the ML service once and run the job | |

### 6.7 Reasoning and push alerts *(deep dive: [6.7-reasoning-push-alerts.md](features/6.7-reasoning-push-alerts.md))*

| # | Check | How | Result |
|---|-------|-----|--------|
| A1 | Daily job runs at 06:00 Helsinki; alert rows by 06:10 | `alert_rules_log.run_at`, `status = ok` | |
| A2 | `GET /api/v1/alerts?as_of=2026-08-15` is non-empty | curl | Pass (2026-11-30, Render service): 500 alerts. |
| A3 | Each alert has `ruleId`, `ruleVersion`, `sentence`, `score`, `confidence`, `zoneId` | JSON shape | Pass (2026-11-30): all 500 alerts carry all six fields. |
| A4 | A push reaches a test **Android** device (iOS is out for the demo, ADR 0009 (`docs/decisions/`)) | Firebase console receipt | |
| A5 | At most 2 alerts per user per day; no repeat within 3 days for a zone and species; none from 21:00 to 07:00 | `push_log` | |
| A6 | Low-confidence alerts are never pushed | `push_log` | |
| A7 | Tapping the notification opens the right zone card | Device | Partly (2026-11-30, Simulator): tapping an alert card in the inbox opens its zone. Only 46 of the 500 alerts were for zones the phone can open; fixed in #137 by listing only those. A pushed notification tap was not tested (needs a device). |

### 6.8 Analytics

| # | Check | How | Result |
|---|-------|-----|--------|
| 1 | `/me/analytics` totals match the picker's own visits and reports | Compare with `GET /visits`, `/me/reports` | Pass (2026-11-30, deployed API): 3 visits and 107.8 min match `/visits` (6469 s), median 40 min, 1 report matches `/me/reports`. |
| 2 | A zone with fewer than 3 contributors shows `suppressed: true` and no counts | Zone with 1 or 2 pickers | Pass (2026-11-30, deployed API): the pilot zone with one picker answers `suppressed: true` for visits and reports, with no counts and an empty daily series. |
| 3 | No response contains a user id, email or nickname | Search a zone response | Pass for one zone response (2026-11-30): no `user_id`, `email`, `nickname` or `display_name` anywhere in it. |
| 4 | The daily chart marks hidden days and the app shows them as hidden | Device | |
| 5 | After hiding a report, the zone analytics refresh within minutes | Admin hide, watch `as_of` | |

### 6.9 Offline mode and privacy

| # | Check | How | Result |
|---|-------|-----|--------|
| 1 | Export returns profile, consents, devices, visits and reports | `POST /me/export` | Pass (2026-11-30, deployed API): profile, 3 consents, 1 device, 5 visits (accepted and rejected), 1 report, and photos. |
| 2 | Delete account revokes tokens, then the purge job anonymises reports and visits (Flow C) | Delete a test account; run the drain | |
| 3 | Data older than 12 months is purged nightly | Insert an old row in a test database and run `purge_personal_data` | |
| 4 | Backups exist, are no more than 30 days old and restore | `backup` workflow run and its restore check | |
| 5 | Reports queued offline send once, in order, when the connection returns | Airplane mode | |

## 2. End-to-end flows

| Flow | Steps | Result |
|------|-------|--------|
| A: one visit, forest to map | Visit, feedback with a photo, sync, detection, trust, score, map | |
| B: morning alert | Data, prediction, reasoning, throttle, push | |
| C: delete my account | Tokens revoked, purge job, data anonymised | |

If all three run on demo day, every core feature is exercised.

## 3. Known risks to check on the day

- **ML on a sleeping free Render plan.** Wake it before a demo, or photo analysis (60 s timeout)
  and scoring (20 s) fail on the first call.
- **Job queue.** Without the `jobs-drain` workflow's secrets, queued recomputes wait for the
  daily 03:00 UTC cron.
- **Zone analytics privacy.** One residual leak is documented in
  [backend-analytics-brief.md](../picky-server/docs/backend-analytics-brief.md) §4.4; do not read
  small-zone figures out loud as if they were anonymous.
- **Password reset** works only when mail is configured and `APP_PUBLIC_URL` is the API origin; open the link on the phone that has the app.

## 4. Sign-off

| Date | Environment | Verified by | Features passed | Features failed |
|------|-------------|-------------|-----------------|-----------------|
| 2026-11-30 | Deployed API (older than `main`), Render reasoning service, iOS Simulator | Remon with Claude Code | None complete. Rows marked pass above; see each feature | 6.4-1 (needs the redeploy). Everything else in the doc not marked above was not run |
