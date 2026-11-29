#!/usr/bin/env bash
# Behaviour tests for keep-warm.sh using a fake curl.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(dirname "$HERE")"
fail=0; pass=0

new_sandbox() {
  SANDBOX="$(mktemp -d)"; mkdir -p "$SANDBOX/bin"; CALLS="$SANDBOX/calls.log"; : > "$CALLS"
  cat > "$SANDBOX/bin/curl" <<FAKE
#!/usr/bin/env bash
echo "curl \$*" >> "$CALLS"
out=""; prev=""
for a in "\$@"; do [ "\$prev" = "-o" ] && out="\$a"; prev="\$a"; done
n=\$(wc -l < "$CALLS" | tr -d ' ')
status="\${FAKE_HTTP_STATUS:-200}"
[ -n "\${FAKE_FAIL_MATCH:-}" ] && case "\$*" in *"\$FAKE_FAIL_MATCH"*) status=503;; esac
[ -n "\${FAKE_FIRST_STATUS:-}" ] && [ "\$n" = "1" ] && status="\$FAKE_FIRST_STATUS"
[ -n "\$out" ] && printf '%s' "\${FAKE_BODY:-{\"status\":\"ok\",\"models\":{}}}" > "\$out"
printf '%s' "\$status"
FAKE
  chmod +x "$SANDBOX/bin/curl"; export PATH="$SANDBOX/bin:$PATH"
}
check() { if [ "$2" -eq 0 ]; then pass=$((pass+1)); echo "ok   $1"; else fail=$((fail+1)); echo "FAIL $1"; fi; }

new_sandbox
out="$(env -u ML_SERVICE_URL "$ROOT/keep-warm.sh" 2>&1)"; code=$?
[ $code -ne 0 ] && echo "$out" | grep -q "ML_SERVICE_URL"; check "requires the service URL" $?

new_sandbox
ML_SERVICE_URL=https://ml.test/ "$ROOT/keep-warm.sh" >/dev/null 2>&1; code=$?
[ $code -eq 0 ] && grep -q "https://ml.test/api/v1/ml/health" "$CALLS" && ! grep -q "X-API-Key" "$CALLS"
check "calls the health route without a key header when none is set" $?

new_sandbox
ML_SERVICE_URL=https://ml.test ML_API_KEY=sekret "$ROOT/keep-warm.sh" >/dev/null 2>&1
grep -q "X-API-Key: sekret" "$CALLS"; check "sends the key when one is set" $?

new_sandbox
out="$(ML_SERVICE_URL=https://ml.test ML_API_KEY=sekret FAKE_HTTP_STATUS=503 "$ROOT/keep-warm.sh" 2>&1)"; code=$?
[ $code -ne 0 ] && echo "$out" | grep -q "503"; check "fails when the service stays down" $?
echo "$out" | grep -q "sekret"; [ $? -ne 0 ]; check "never prints the key" $?

new_sandbox
ML_SERVICE_URL=https://ml.test FAKE_FIRST_STATUS=502 "$ROOT/keep-warm.sh" >/dev/null 2>&1; code=$?
[ $code -eq 0 ] && [ "$(wc -l < "$CALLS" | tr -d ' ')" = "2" ]; check "retries once, so a cold start that fails the first call still passes" $?

new_sandbox
out="$(ML_SERVICE_URL=https://ml.test FAKE_BODY='<html>sleeping</html>' "$ROOT/keep-warm.sh" 2>&1)"; code=$?
[ $code -ne 0 ]; check "fails when a 200 is not the service's health answer" $?

new_sandbox
env -u ML_SERVICE_URL REASONING_SERVICE_URL=https://reasoning.test "$ROOT/keep-warm.sh" >/dev/null 2>&1; code=$?
[ $code -eq 0 ] && grep -q "https://reasoning.test/health" "$CALLS" && ! grep -q "/api/v1/ml/health" "$CALLS"
check "keeps only the reasoning service awake when no ML URL is set" $?

new_sandbox
ML_SERVICE_URL=https://ml.test REASONING_SERVICE_URL=https://reasoning.test/ "$ROOT/keep-warm.sh" >/dev/null 2>&1; code=$?
[ $code -eq 0 ] && grep -q "https://ml.test/api/v1/ml/health" "$CALLS" && grep -q "https://reasoning.test/health" "$CALLS"
check "keeps both services awake when both URLs are set" $?

new_sandbox
out="$(ML_SERVICE_URL=https://ml.test REASONING_SERVICE_URL=https://reasoning.test FAKE_FAIL_MATCH=reasoning "$ROOT/keep-warm.sh" 2>&1)"; code=$?
[ $code -ne 0 ] && echo "$out" | grep -qi "reasoning"; check "fails, naming the service, when only the reasoning service is down" $?
grep -q "https://ml.test/api/v1/ml/health" "$CALLS"; check "still pings the ML service when the reasoning service is down" $?

new_sandbox
out="$(env -u ML_SERVICE_URL -u REASONING_SERVICE_URL "$ROOT/keep-warm.sh" 2>&1)"; code=$?
[ $code -ne 0 ] && echo "$out" | grep -q "REASONING_SERVICE_URL"; check "the missing-URL error names both settings" $?

echo "$pass passed, $fail failed"; [ $fail -eq 0 ]
