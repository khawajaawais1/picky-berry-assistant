# ADR 0010 – Marketplace (E1) is paused

* **Status:** proposed · **Date:** 2026-11-29 · **Deciders:** Remon (team to confirm) · **Feature(s):** E1

## Context
The backend removed every `/market/*` endpoint, so the app's marketplace screens could only
fail. The app now shows them as unavailable (PR #80) and Privacy settings no longer links to them.
Escrow and payments were never built, and E1 is a desired extra, not core.

## Decision
The marketplace stays paused through the demo. The demo script does not include it, and the
screens remain in the code behind the "not available" message.

## Consequences
No dead links or failing screens in the demo. If the team brings E1 back, it needs a service
(new `marketplace` module), a payments interface in test mode, and the app screens re-enabled.
