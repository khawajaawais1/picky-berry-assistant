#!/usr/bin/env bash
# Drains the API's job queue: recompute after a trusted report, analytics refresh, purge.
# Vercel's cron only fires once a day, so this is called every few minutes from GitHub Actions.
#   JOBS_API_BASE_URL  e.g. https://<host>/api/v1
#   JOBS_RUN_TOKEN     the API's JOBS_RUN_TOKEN (a secret; never printed)
set -euo pipefail

: "${JOBS_API_BASE_URL:?JOBS_API_BASE_URL is required}"
: "${JOBS_RUN_TOKEN:?JOBS_RUN_TOKEN is required}"
BASE="${JOBS_API_BASE_URL%/}"

BODY="$(mktemp)"
trap 'rm -f "$BODY"' EXIT
STATUS="$(curl -sS --max-time 60 -o "$BODY" -w '%{http_code}' -X POST \
  -H "X-Jobs-Token: ${JOBS_RUN_TOKEN}" "$BASE/internal/jobs/run")"

if [ "$STATUS" != "200" ] && [ "$STATUS" != "201" ]; then
  echo "job drain failed: HTTP $STATUS" >&2
  exit 1
fi
echo "job drain ok: $(head -c 300 "$BODY")"
