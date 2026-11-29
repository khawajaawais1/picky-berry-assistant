# Feature catalogue

All 20 functions from the HW4 design, in three levels. Each **core** feature gets a deep
dive before the service behind it is built (copy [TEMPLATE.md](TEMPLATE.md) to
`docs/features/<id>-<slug>.md`).
Update the **Status** column in the same PR that changes a feature.

Status: ⬜ not started · 📝 deep dive written · 🟡 in progress · ✅ done (acceptance criteria pass on staging)

**Status names its layer.** The app is built ahead of the services, so a row marked
**app 🟡** has screens that exist and run on device records or the committed zone stub, while
the API, model or pipeline behind them stays **⬜**. The app's own record of which screen each
frame became is [app/docs/design-source.md](../../app/docs/design-source.md); what each
screen can honestly claim is [app/PROJECT.md](../../app/PROJECT.md). Those screens were built
from the Figma frames **before** this catalogue's deep dives for 6.1, 6.3, 6.4 and 6.7–6.9; the
deep dive is still the gate before the service behind a screen is built.

## Core (MVP) — architecture doc §6

How to verify each row on staging and record the result: [../staging-verification.md](../staging-verification.md).

| ID | Feature | Backend module(s) | App screens | Lead · co-owners | Sprint | Deep dive | Status |
|----|---------|-------------------|-------------|------------------|--------|-----------|--------|
| 6.1 | Accounts and roles (picker, admin; buyer reserved) | `accounts` | Login / register, consent | Hassan · Salman, Sabih | 1–2 | — | 🟡 app screens + secure API session · API ✅ auth, roles and consent · reset/verification mail via Resend merged, off until `MAIL_MODE=resend` is configured; the API serves the link's landing page (ADR 0011), set `APP_PUBLIC_URL` to the API origin |
| 6.2 | Live site map with yield score & confidence | `zones`, `prediction`, `ingest` | Map home, zone sheet, near me | Awais, Hassan, Salman, Remon · Asmer, Sabih | 1–2 | [6.2-live-site-map.md](6.2-live-site-map.md) | ✅ app (map-first, live location, API wired) · data 🟡 · API ✅ (endpoints + contracts) · job queue drained every 5 min by a workflow (needs `JOBS_*` secrets) |
| 6.3 | GPS visit detection (arrive / pick / leave) | `visits` | Active visit | Salman · Hassan | 2 | — | ✅ app tracker (foreground, outbox, API wired) · API ✅ |
| 6.4 | Feedback (rating, amount, photo) | `feedback`, `media` | Feedback | Hassan · Salman, Sabih, Remon (YOLO) | 2 | — | 🟡 app feedback + photo analysis · photos taken offline are queued on the phone and analysed on reconnect (built, not yet run on a device) · API ✅ reports/media · trust weighting 6.5 🟡 |
| 6.5 | Validation and trust weighting | `trust` | — (shows in scores) | Hassan · Remon | 2 | — | 🟡 API ✅ trust updates, fraud flags, consensus · admin report visibility ✅ · trust editor and confirm/reject verdicts, audited, API and console built ([ADR 0012](../decisions/0012-admin-trust-editor-and-verdicts.md), supersedes 0008), not yet run on staging |
| 6.6 | Yield prediction (phenology baseline → XGBoost) | `prediction`, `ingest` | Zone sheet (why) | Remon · Awais | 2–3 | — | 🟡 API ✅ score pipeline + nightly job (03:00 UTC) · keep-warm workflow for the sleeping free ML service merged, off until `ML_SERVICE_URL` is a secret · staging/ML validation ⬜ |
| 6.7 | Reasoning and explainable push alerts | `reasoning` | Alerts inbox | Asmer · Sabih (FCM), Hassan | 3 | [6.7-reasoning-push-alerts.md](6.7-reasoning-push-alerts.md) | ✅ backend deployed (Render) · DB migrated · 74 tests · FCM creds uploaded (Android) · app deep-link wired · iOS skipped ([ADR 0009](../decisions/0009-skip-ios-push-for-demo.md)) · alerts follow the latest successful run (a past-dated demo run no longer lingers) · Alerts screen can retry · reasoning service kept warm by `ml-keep-warm` once `REASONING_SERVICE_URL` is a secret |
| 6.8 | Analytics (median stay time, trends) | `analytics` | My stats, admin page | Hassan · Sayeem | 3 | — | 🟡 app analytics cards (API wired) · API ✅ (endpoints + contracts) · zone figures are computed live, hide small days and species, and are served for 7/30/90-day windows only; one residual (a hidden day recoverable from the window total) is documented in the analytics brief · not yet run on staging |
| 6.9 | Offline mode and privacy (GDPR) | `accounts`, all | Profile & privacy, offline area | Salman · Hassan | 3 | — | 🟡 app privacy/offline screens + outbox · queued visits, photos and reports sent automatically when the connection returns · sync centre shows what waits, last sync and storage (app-side, not yet run on a device offline) · reports saved on a phone were never read back from SQLite, fixed · offline map area ⬜ · API ✅ export/delete + 12-month purge · backup and restore-test scripts + nightly workflow merged, not yet run (needs `BACKUP_*`/`AWS_*` secrets) |

## Desired extras — after core is stable (architecture doc §16 hooks)

| ID | Feature | Hook already in the MVP | Sprint | Status |
|----|---------|------------------------|--------|--------|
| E1 | Marketplace with escrow (listings, orders, chat, ratings, disputes) | `buyer` role, new `marketplace` module, payments behind a service interface (test mode) | 3–4 | 🟡 app screens (demo listings, test-mode order) · escrow/payments ⬜ · paused ([ADR 0010](../decisions/0010-marketplace-paused.md)) |
| E2 | Video analysis & fraud checks | media pipeline + job queue; `reports.flags` | 4 | ⬜ |
| E3 | Rewards, tiers, badge | trust + visit/report history stored | 4 | ⬜ |
| E4 | Safety: route back & SOS | phone keeps the GPS track locally → offline route back | 4 | ⬜ |
| E5 | Admin & verification tools | `admin` role, `/admin/*`, `audit_log` | 3–4 | 🟡 [all in-scope work complete](E5-admin-tools.md); staging verification pending, trust/geometry/media intentionally out |

## Future developments — not in the course scope

| ID | Feature | Door left open by |
|----|---------|------------------|
| F1 | LLM assistant (FI/EN) | explanations and rules are structured data; add `/assistant` |
| F2 | Planner & multi-agent backend | modules expose service interfaces an agent can call as tools |
| F3 | Linked Data | ontology IRIs + JSON-LD `@context` already on the API |
| F4 | Drone & wild-bee data | new ingest pipeline writing extra `zone_features` columns |
| F5 | Cognitive zone judgement | plugs into the score fusion step like the yield model |
| F6 | Growing beyond Finland (microservices / Kubernetes) | module boundaries + one image with a `ROLE` switch |

## Cross-feature dependencies (who feeds whom)

```
6.1 accounts ─► every user-facing feature (JWT, roles, consent)
6.2 map ◄── data/ (zones, weather, NDVI, basemap) ◄── 6.6 prediction ◄── 6.5 trust ◄── 6.4 feedback ◄── 6.3 visits
6.7 alerts ◄── 6.2 scores + ontology rules (Asmer) ──► FCM (Sabih)
6.8 analytics ◄── 6.3 visits + 6.4 reports
6.9 offline/privacy ── cross-cutting: outbox + SQLite cache (app), export/delete (backend)
```
