# ADR 0012 – Admins can set trust and give trust-changing verdicts

* **Status:** proposed · **Date:** 2026-11-29 · **Deciders:** Remon (team to confirm) · **Feature(s):** 6.5, E5 · **Supersedes:** [ADR 0008](0008-defer-trust-editor-and-verdicts.md)

## Context
ADR 0008 deferred a trust editor. The consequence it named was real: a wrongly penalised user
could only be corrected by an engineer editing the database. The audit log (`audit_log`, with
reason, before and after) and the live trust read at scoring time now make a controlled editor
cheap.

## Decision
1. **Trust editor.** `PATCH /admin/users/:id/trust { trust, reason }` sets a user's trust to a
   value from 0 to 1. The reason is required (at least 10 characters). The change is written to
   `audit_log` as `user.trust` with before and after, and the zones that user recently reported in
   are queued for a score recompute.
2. **Verdicts.** `POST /admin/reports/:id/verdict` also accepts `confirm` and `reject`.
   `confirm` raises the reporter's trust by 0.05 and `reject` lowers it by 0.10, both clamped to
   0 to 1. `reject` also hides the report (the existing `admin_hidden` flag). A report can be
   judged once; a repeat is a 409. The reason is required (at least 10 characters). A report whose
   reporter was anonymised cannot be judged.
3. **Never edit reports.** A verdict moves trust and visibility only. It never changes a rating.
4. `hide` and `restore` are unchanged and still do not touch trust.

## Consequences
The deltas are fixed constants in `trust-policy.ts`, so changing them is a code review, not a
console action. Automatic updates keep running and can move trust again after a manual edit; the
audit log shows both. Scores are recomputed by the job queue, so the effect appears within the
drain interval. Restoring a rejected report does not give the trust back; use the editor.
