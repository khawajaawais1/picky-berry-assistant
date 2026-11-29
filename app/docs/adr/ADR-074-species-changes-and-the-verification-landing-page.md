# ADR-074 — A species changes only by an app release, and verification mail waits for a landing page

- **Status:** Proposed (2026-11-29) — two operational rules behind ADR-073's decision, for the team
  to confirm.
- **Date:** 2026-11-29
- **Deciders:** Drafted by the app developer; the plan's task 9 asks the team to confirm.
- **Extends:** [ADR-073](ADR-073-species-list-and-email-verification.md) (the decision not to adopt
  `GET /species` or `POST /auth/verify-email`), [ADR-059](ADR-059-email-password-replaces-the-code-screen.md)
  (the code screen is retired), [ADR-017](ADR-017-localization.md) (typed catalogues),
  [ADR-065](ADR-065-the-api-issues-the-credential.md) (the bearer credential).

## Context

ADR-073 decided that the app keeps its own species list and does not call email verification. Two
rules about changing either of them were not written down, and the code makes both concrete:

- **The list is read before any request.** `SPECIES` types the chips, the saved-zone records, the
  queued reports and the query parameters, and its names live in the typed catalogues in both
  languages (`report.species.*`, joined by `species-copy.ts`). The four codes are `lingonberry`,
  `bilberry`, `cloudberry`, `crowberry`; `isSpecies` refuses anything else at the route boundary.
- **The API validates the same vocabulary.** `GET /species` answers code, `name_fi`, `name_en`,
  Latin name, colour and season days, privately cached and behind the bearer token. Its four codes
  are the app's four (`picky-server/src/species/species.constants.ts`), and `SpeciesService.validate`
  refuses any other code with a 422 on the endpoints that take one.
- **Verification is a token flow with no app screen.** Registration mints a 24-hour token and mails a
  link to `/verify-email?token=…`; `POST /auth/verify-email` is public and sets `email_verified_at`.
  Nothing in the API gates on it. The app has no `/verify-email` route, and its account row reports
  `email_verified` from `/me`, nothing more.

## Decision

1. **A species changes only by an app release.** Adding one is a code change with three parts: the
   code in `SPECIES`, its name in both catalogues, and a test. The app never fetches `/species` to
   discover one.
2. **The app's codes and the API's validated codes are kept equal by review.** They are identical
   today. A code that exists only on the server is still usable by the admin and analytics paths,
   but it reaches no chip until the app ships it, and the app's `isSpecies` refuses it before any
   request.
3. **The app never requests or accepts a verification code and never claims delivery.** The account
   row says only what `/me` answered; no screen offers a code, a resend or a confirmation.
4. **Real mail waits for the verification link to have a destination.** When the API's console mail
   is replaced with real delivery, `/verify-email?token=…` must resolve somewhere: a server-hosted
   confirmation page (no app change) or a deep link into the app (its own ADR and test-first task).
   Enabling mail before either exists would send people to a dead page.

## Alternatives considered

- **Fetch `/species` on start and cache it.** The chips, saved zones and queued reports would need a
  session and a network before they could name anything, the first offline launch would have no
  vocabulary, and the names would leave the typed catalogues (ADR-017) for data.
- **Generate the list from `/species` at build time.** Same copy and typing costs, plus a
  release-time dependency on the API. Worth revisiting only if the vocabulary grows large.
- **Revive the verification screen.** There is no delivery channel (mail is console-only), the API
  requires no verified email, and ADR-059 recorded the screen's retirement.
- **Enable real mail now and let the link fail until someone builds a page.** It converts an unused
  endpoint into a broken promise and support noise; the page is a small, separate piece of work.

## Consequences

- The two species lists must be reconciled by review when one changes; a shared contract test would
  need the server package imported into the app's suite, which this repository does not do.
- The app refuses unknown query values before any request, and the API answers 422 if a code it does
  not know is ever sent.
- `GET /species` and `POST /auth/verify-email` stay server-only; the integration plan's note 12 and
  the ADR index record these rules.
- The API's mail stays console-only until a landing page exists, whichever side builds it.
