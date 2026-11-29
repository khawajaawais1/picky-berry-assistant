#!/usr/bin/env bash
# Keeps the Render free-plan services awake. Render sleeps a web service after ~15 minutes without
# traffic; the first photo analysis or score after that times out (60 s and 20 s limits) and the
# first Alerts load takes ~40 s. A health call every few minutes avoids the sleep; the retry
# covers a call that lands mid-wake. Every configured service is checked, even if another is down.
#   ML_SERVICE_URL         the ML service origin, e.g. https://picky-berry-assistant.onrender.com
#   ML_API_KEY             optional, sent to the ML service as X-API-Key (a secret; never printed)
#   REASONING_SERVICE_URL  the reasoning / push service origin, e.g. https://picky-backend.onrender.com
# At least one URL is required.
set -euo pipefail

if [ -z "${ML_SERVICE_URL:-}" ] && [ -z "${REASONING_SERVICE_URL:-}" ]; then
  echo "ML_SERVICE_URL or REASONING_SERVICE_URL is required" >&2
  exit 2
fi

BODY="$(mktemp)"
trap 'rm -f "$BODY"' EXIT

# keep_warm <name> <url> [curl args...]: two attempts at the health URL.
keep_warm() {
  local name="$1" url="$2"
  shift 2
  local status=000
  for attempt in 1 2; do
    status="$(curl -sS --max-time 90 -o "$BODY" -w '%{http_code}' "$@" "$url" || true)"
    if [ "$status" = "200" ] && grep -q '"status"' "$BODY"; then
      echo "$name service awake (attempt $attempt)"
      return 0
    fi
    echo "$name health attempt $attempt: HTTP $status" >&2
  done
  echo "$name service did not answer its health check: HTTP $status" >&2
  return 1
}

failed=0

if [ -n "${ML_SERVICE_URL:-}" ]; then
  HEADERS=()
  if [ -n "${ML_API_KEY:-}" ]; then HEADERS=(-H "X-API-Key: ${ML_API_KEY}"); fi
  keep_warm ml "${ML_SERVICE_URL%/}/api/v1/ml/health" ${HEADERS[@]+"${HEADERS[@]}"} || failed=1
fi

if [ -n "${REASONING_SERVICE_URL:-}" ]; then
  keep_warm reasoning "${REASONING_SERVICE_URL%/}/health" || failed=1
fi

exit "$failed"
