#!/usr/bin/env bash
# Behaviour tests for drain.sh using a fake curl.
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
[ -n "\$out" ] && echo '{"claimed":1}' > "\$out"
printf '%s' "\${FAKE_HTTP_STATUS:-201}"
FAKE
  chmod +x "$SANDBOX/bin/curl"; export PATH="$SANDBOX/bin:$PATH"
}
check() { if [ "$2" -eq 0 ]; then pass=$((pass+1)); echo "ok   $1"; else fail=$((fail+1)); echo "FAIL $1"; fi; }

new_sandbox
out="$(env -u JOBS_API_BASE_URL JOBS_RUN_TOKEN=t "$ROOT/drain.sh" 2>&1)"; code=$?
[ $code -ne 0 ] && echo "$out" | grep -q "JOBS_API_BASE_URL"; check "requires the base URL" $?

new_sandbox
out="$(JOBS_API_BASE_URL=https://x.test/api/v1 env -u JOBS_RUN_TOKEN "$ROOT/drain.sh" 2>&1)"; code=$?
[ $code -ne 0 ] && echo "$out" | grep -q "JOBS_RUN_TOKEN"; check "requires the token" $?

new_sandbox
JOBS_API_BASE_URL=https://x.test/api/v1/ JOBS_RUN_TOKEN=sekret "$ROOT/drain.sh" >/dev/null 2>&1; code=$?
[ $code -eq 0 ] && grep -q -- "-X POST" "$CALLS" && grep -q "https://x.test/api/v1/internal/jobs/run" "$CALLS" && grep -q "X-Jobs-Token: sekret" "$CALLS"
check "posts to /internal/jobs/run with the token header" $?

new_sandbox
out="$(FAKE_HTTP_STATUS=401 JOBS_API_BASE_URL=https://x.test/api/v1 JOBS_RUN_TOKEN=sekret "$ROOT/drain.sh" 2>&1)"; code=$?
[ $code -ne 0 ] && echo "$out" | grep -q "401"; check "fails on a rejected token" $?

echo "$out" | grep -q "sekret"; [ $? -ne 0 ]; check "never prints the token" $?

new_sandbox
FAKE_HTTP_STATUS=503 JOBS_API_BASE_URL=https://x.test/api/v1 JOBS_RUN_TOKEN=t "$ROOT/drain.sh" >/dev/null 2>&1
[ $? -ne 0 ]; check "fails on a server error" $?

echo "$pass passed, $fail failed"; [ $fail -eq 0 ]
