# ADR 0011 – The API serves the password-reset landing page

* **Status:** proposed · **Date:** 2026-11-29 · **Deciders:** Remon (team to confirm) · **Feature(s):** 6.1

## Context
The reset email carries `APP_PUBLIC_URL/reset-password?token=…`. The team has no website, and mail
clients open https links, not app schemes, so the link had no destination. The app already has the
`/reset-password` route and the `picky://` scheme.

## Decision
The API serves `GET /reset-password?token=…` (aliased from the root, like `/health`). A token of
the expected shape gets a small page with an "Open Picky" link to `picky://reset-password?token=…`;
anything else gets a 400 page with no app link. The page is `no-store`, sends no referrer, is
`noindex`, is throttled to 30 requests a minute, echoes no other input and never logs the token.
`APP_PUBLIC_URL` is set to the API origin in the deploy environment.

## Consequences
No website is needed for the demo. The token is single use and expires in one hour, as before.
Email verification stays not adopted (ADR-073/074). Desktop users who open the link on a computer
see the button but have no app to open; they request a new link on the phone.
