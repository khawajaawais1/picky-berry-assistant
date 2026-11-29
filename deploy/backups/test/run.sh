#!/usr/bin/env bash
# Behaviour tests for backup.sh and restore-test.sh using fake pg_dump, pg_restore, psql and aws.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(dirname "$HERE")"
fail=0
pass=0

new_sandbox() {
  SANDBOX="$(mktemp -d)"
  mkdir -p "$SANDBOX/bin"
  CALLS="$SANDBOX/calls.log"
  : > "$CALLS"
  for tool in pg_dump pg_restore psql aws; do
    cat > "$SANDBOX/bin/$tool" <<FAKE
#!/usr/bin/env bash
echo "$tool \$*" >> "$CALLS"
if [ "$tool" = "pg_dump" ]; then
  out=""; for a in "\$@"; do case "\$a" in --file=*) out="\${a#--file=}";; esac; done
  [ -n "\$out" ] && echo dump > "\$out"
fi
if [ "$tool" = "aws" ] && [ "\$2" = "ls" ]; then cat "$SANDBOX/ls.txt" 2>/dev/null; fi
if [ "$tool" = "psql" ]; then echo "\${FAKE_PSQL_OUT:-5}"; fi
exit 0
FAKE
    chmod +x "$SANDBOX/bin/$tool"
  done
  export PATH="$SANDBOX/bin:$PATH"
}

check() { # name, condition-exit-code
  if [ "$2" -eq 0 ]; then pass=$((pass+1)); echo "ok   $1"; else fail=$((fail+1)); echo "FAIL $1"; fi
}

# 1. refuses to run without a database URL
new_sandbox
out="$(env -u DATABASE_URL BACKUP_BUCKET=s3://b "$ROOT/backup.sh" 2>&1)"; code=$?
[ $code -ne 0 ] && echo "$out" | grep -q "DATABASE_URL"; check "backup requires DATABASE_URL" $?

# 2. dumps in custom format and uploads a timestamped file
new_sandbox
out="$(DATABASE_URL='postgres://u:s3cret@h/db' BACKUP_BUCKET=s3://bkt/picky "$ROOT/backup.sh" 2>&1)"; code=$?
[ $code -eq 0 ] && grep -q -- "--format=custom" "$CALLS" && grep -Eq "aws s3 cp .* s3://bkt/picky/picky-[0-9]{8}T[0-9]{6}Z\.dump" "$CALLS"
check "backup dumps and uploads a timestamped file" $?

# 3. never prints the password
echo "$out" | grep -q "s3cret"; [ $? -ne 0 ]; check "backup does not print the password" $?

# 4. prunes only files older than the retention window
new_sandbox
old="picky-20200101T030000Z.dump"; recent="picky-$(date -u +%Y%m%dT%H%M%SZ).dump"
printf '2020-01-01 03:00:00 10 %s\n2026-01-01 03:00:00 10 %s\n' "$old" "$recent" > "$SANDBOX/ls.txt"
DATABASE_URL='postgres://u:p@h/db' BACKUP_BUCKET=s3://bkt/picky BACKUP_RETENTION_DAYS=14 "$ROOT/backup.sh" >/dev/null 2>&1
grep -q "aws s3 rm s3://bkt/picky/$old" "$CALLS" && ! grep -q "aws s3 rm s3://bkt/picky/$recent" "$CALLS"
check "backup prunes only expired files" $?

# 5. restore test refuses to touch the live database
new_sandbox
out="$(DATABASE_URL='postgres://u:p@h/db' RESTORE_DATABASE_URL='postgres://u:p@h/db' BACKUP_BUCKET=s3://bkt/picky "$ROOT/restore-test.sh" 2>&1)"; code=$?
[ $code -ne 0 ] && echo "$out" | grep -qi "same"; check "restore test refuses the live database" $?

# 6. restore test restores the newest dump and checks tables
new_sandbox
printf '2026-11-01 03:00:00 10 picky-20261101T030000Z.dump\n2026-11-02 03:00:00 10 picky-20261102T030000Z.dump\n' > "$SANDBOX/ls.txt"
DATABASE_URL='postgres://u:p@h/db' RESTORE_DATABASE_URL='postgres://u:p@h/scratch' BACKUP_BUCKET=s3://bkt/picky "$ROOT/restore-test.sh" >/dev/null 2>&1; code=$?
[ $code -eq 0 ] && grep -q "picky-20261102T030000Z.dump" "$CALLS" && grep -q "pg_restore" "$CALLS"
check "restore test restores the newest dump" $?

# 7. restore test fails when the restored database has no users table rows
new_sandbox
printf '2026-11-02 03:00:00 10 picky-20261102T030000Z.dump\n' > "$SANDBOX/ls.txt"
FAKE_PSQL_OUT=0 DATABASE_URL='postgres://u:p@h/db' RESTORE_DATABASE_URL='postgres://u:p@h/scratch' BACKUP_BUCKET=s3://bkt/picky "$ROOT/restore-test.sh" >/dev/null 2>&1; code=$?
[ $code -ne 0 ]; check "restore test fails on an empty restore" $?

echo "$pass passed, $fail failed"
[ $fail -eq 0 ]
