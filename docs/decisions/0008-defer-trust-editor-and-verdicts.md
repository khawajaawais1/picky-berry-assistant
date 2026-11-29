# ADR 0008 – Defer the trust editor and trust-changing verdicts

* **Status:** superseded by [ADR 0012](0012-admin-trust-editor-and-verdicts.md) · was proposed · **Date:** 2026-11-29 · **Deciders:** Remon (team to confirm) · **Feature(s):** 6.5, E5

## Context
Trust updates, fraud flags and consensus run automatically (6.5). Admins can hide or restore a
report, which does not change trust. Editing a user's trust or issuing a validation verdict needs
the rule set from the architecture doc's ADR-009, a way to explain a manual change to the picker,
and an audit trail that can be reviewed. None of that exists, and sprint 4 is for testing and the
17 Dec demo.

## Decision
For the demo, admins cannot edit trust scores or issue trust-changing verdicts. Trust stays
read-only in the admin console. Report visibility moderation stays.

## Consequences
A wrongly penalised user cannot be corrected from the console; the fix is a database change by
an engineer. Revisit after the demo, starting from ADR-009 and `audit_log`.
