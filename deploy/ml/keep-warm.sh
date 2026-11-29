#!/usr/bin/env bash
# Keeps the ML service awake. Render's free plan sleeps a web service after ~15 minutes without
# traffic, and the first photo analysis or score after that times out (60 s and 20 s limits).
# A health call every few minutes avoids the sleep; the retry covers a call that lands mid-wake.
#   ML_SERVICE_URL  e.g. https://picky-berry-assistant.onrender.com
#   ML_API_KEY      optional, sent as X-API-Key (a secret; never printed)
set -euo pipefail

: "${ML_SERVICE_URL:?ML_SERVICE_URL is required}"
BASE="${ML_SERVICE_URL%/}"

HEADERS=()
if [ -n "${ML_API_KEY:-}" ]; then HEADERS=(-H "X-API-Key: ${ML_API_KEY}"); fi

BODY="$(mktemp)"
trap 'rm -f "$BODY"' EXIT

STATUS=000
for attempt in 1 2; do
  STATUS="$(curl -sS --max-time 90 -o "$BODY" -w '%{http_code}' \
    ${HEADERS[@]+"${HEADERS[@]}"} "$BASE/api/v1/ml/health" || true)"
  if [ "$STATUS" = "200" ] && grep -q '"status"' "$BODY"; then
    echo "ml service awake (attempt $attempt)"
    exit 0
  fi
  echo "ml health attempt $attempt: HTTP $STATUS" >&2
done

echo "ml service did not answer its health check: HTTP $STATUS" >&2
exit 1
