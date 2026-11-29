# API integration plan

**Source:** `https://picky-berry-assistant.vercel.app/docs` (OpenAPI 3.1 at `/docs-json`,
"Berry Picker Zones API" 1.0.0). Base path `/api/v1`. Everything except `/auth/*` requires a
bearer token, `/species` included. The auth model is [ADR-065](../adr/ADR-065-the-api-issues-the-credential.md).

Every phase is test-first (AGENTS.md §4): an injected `fetch` recorder, with no network in the
suite.

| #   | Phase                    | Endpoints                                                                                          | Replaces                                                    | Status      |
| --- | ------------------------ | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ----------- |
| 0   | Transport                | (all)                                                                                              | nothing; new `src/services/api/`                            | Done        |
| 1   | Auth and session         | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout` (verify-email not adopted, ADR-073) | stand-in session port, in-memory store → secure store      | Done        |
| 2   | Zones                    | `GET /zones` (bbox + species); `/zones/near` remains server-only under the no-live-coordinate rule | `testZoneSource` behind the `ZoneSource` port               | Done        |
| 3   | Zone details             | `GET /zones/{id}`, `/zones/{id}/explanation`, `/zones/{id}/history` (species list kept in app, ADR-073) | screen 07's sample outlook and reports                      | Done        |
| 4   | Visits                   | `POST /visits` (idempotent `client_id`), `GET /visits`                                             | local-only visit lifecycle; outbox flush                    | Done        |
| 5   | Account and privacy      | `GET/PATCH/DELETE /me`, `PATCH /me/privacy`, `POST /me/export`, `POST /me/devices`                 | privacy screens' local state, your-data export              | Done        |
| 6   | Offline                  | `GET /zones/snapshot` (full and incremental)                                                       | downloads screen's stand-in                                 | Done        |
| 7   | Feedback contract        | `POST /reports`, `POST /visits/{id}/feedback` (submission_id + ratings, amount_l)             | old single-report body                                      | Done        |
| 8   | Analytics                | `GET /me/analytics`, `GET /analytics/zones/{id}`                                               | new adapters (no screen yet)                                | Done        |
| 9   | Media / photos           | `POST /media/analyze`                                                                          | feedback screen's photo row (online analysis only)          | Done        |

## Known contract gaps to raise with the backend team

1. Resolved in phase 2: a served feature's one species becomes the zone's only score, and a null
   `name` gets the data contract's fallback ("Zone 50E25", from the H3 cell).
2. Resolved in phase 2: the map does not load by viewport, so `GET /zones` is asked for a fixed
   pilot bbox (`PILOT_BBOX`) at zoom 12. Viewport loading needs a map that pans first.
3. Resolved: the reset screen asks `POST /auth/password-reset` (picky-server PR #24) and claims an
   accepted request, not a sent email, while the API's mail is console-only. The Firebase reset
   adapter and its key are removed.
4. Corrected: `/health` was never broken. The served OpenAPI document gives it a per-path `/`
   server, which this plan first missed. #24 also serves it at `/api/v1/health` for uniformity.
5. Resolved by [ADR-068](../adr/ADR-068-registration-records-the-notice-version.md): the API refuses empty consents (`422 CONSENT_REQUIRED`), so registration records the device notice's version (`device-notice-2026-11-21`) as both versions until real terms exist.
6. Resolved by [ADR-066](../adr/ADR-066-the-tracker-is-mounted-over-the-zone-service.md): the app
   shell mounts the visit tracker over the zone service's zones, and finalized visits post to
   `POST /visits`. Finalized unsent visits survive in the durable outbox; an open visit does not.
7. Resolved after phase 5 (checked against the code on 2026-11-29): `PATCH /me` (nickname, alert
   radius, species interest, language) and `PATCH /me/privacy` (spot visibility) are called by the
   account-security and privacy-settings screens and the alerts screen's preferences card
   ([ADR-067](../adr/ADR-067-the-account-holds-its-preferences-and-push-registration.md)), and
   `POST /me/devices` runs from `PushRegistration`, mounted in the app shell, which hands over the
   push token once the platform allows alerts. `background_location` stays false (ADR-056). What
   has not been checked is a real push arriving on a physical device.
8. Resolved: the zones API's fifth ripeness state, `off_season`, is accepted at both mobile
   validation boundaries and has Finnish and English copy; it no longer drops an otherwise valid
   zone from the map.
9. Resolved: visit writes send `client_id` as the documented `Idempotency-Key`, and the API's CORS
   preflight allows that header. The transport exposes only this UUID header rather than arbitrary
   caller-controlled header overrides.
10. Resolved without transmitting position: visit tracking selects the 20 nearest polygons locally
    from `GET /zones` and rebuilds the set after 2 km. It does not call `/zones/near`, because doing
    so would put the foreground fix in a request query and violate the app's no-live-coordinate rule.
11. Paused: picky-server `b0273fa` removed the marketplace module, so `/market/*` is gone. The
    Privacy settings row no longer offers the marketplace, and the four `marketplace*` routes show
    a “not available” message instead of calling the API. The screens stay in
    `features/marketplace` until the team decides where the marketplace is served from.
12. Extended by [ADR-074](../adr/ADR-074-species-changes-and-the-verification-landing-page.md): a
    species ships by an app change (code, both catalogue names, a test), the app never requests or
    accepts a verification code, and real mail waits until the verification link has a destination.
