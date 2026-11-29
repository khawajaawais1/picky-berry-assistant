# ADR-073 — The app keeps its own species list and does not call email verification

**Status:** Accepted
**Date:** 2026-11-29

## Context

`docs/plans/api-integration-plan.md` marks `GET /species` and
`POST /auth/verify-email` as done, but no code in the app calls either. The
app ships its own species list (used for offline scoring and display), and the
email-verification screen was retired. `/zones/near` is correctly server-only
under the no-live-coordinate rule (ADR-010).

## Decision

- **Species:** keep the app's own species list. It works offline, matches the
  scoring model's fixed vocabulary, and avoids a network dependency on a
  screen that must render without connectivity.
- **Email verification:** not required anywhere in the app. Registration does not
  gate access on a verified email, and the retired verification screen is not
  revived.

Neither endpoint is adopted. If either is adopted later, it becomes its own
test-first task.

## Consequences

- `GET /species` and `POST /auth/verify-email` stay server-side capabilities
  with no app caller. The integration plan's table is corrected to say so.
- The app's species vocabulary must be kept in sync with the backend's by
  review, not by a runtime fetch.
