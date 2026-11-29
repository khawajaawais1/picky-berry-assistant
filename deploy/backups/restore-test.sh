#!/usr/bin/env bash
# Restores the newest backup into a scratch database and checks it holds data.
#   RESTORE_DATABASE_URL   scratch database; must NOT be the live DATABASE_URL
#   BACKUP_BUCKET          same bucket backup.sh writes to
set -euo pipefail

: "${RESTORE_DATABASE_URL:?RESTORE_DATABASE_URL is required}"
: "${BACKUP_BUCKET:?BACKUP_BUCKET is required}"
if [ "${RESTORE_DATABASE_URL}" = "${DATABASE_URL:-}" ]; then
  echo "RESTORE_DATABASE_URL is the same as DATABASE_URL; refusing to restore over the live database" >&2
  exit 1
fi
BUCKET="${BACKUP_BUCKET%/}"

LATEST="$(aws s3 ls "$BUCKET/" | awk '{print $4}' | grep -E '^picky-[0-9]{8}T[0-9]{6}Z\.dump$' | sort | tail -n 1)"
if [ -z "$LATEST" ]; then
  echo "no backups found in $BUCKET" >&2
  exit 1
fi

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
aws s3 cp "$BUCKET/$LATEST" "$WORK/$LATEST" --only-show-errors
pg_restore --dbname="$RESTORE_DATABASE_URL" --clean --if-exists --no-owner --no-privileges "$WORK/$LATEST"

USERS="$(psql "$RESTORE_DATABASE_URL" -At -c 'SELECT count(*) FROM users')"
ZONES="$(psql "$RESTORE_DATABASE_URL" -At -c 'SELECT count(*) FROM zones')"
echo "restored $LATEST: users=$USERS zones=$ZONES"
if [ "$USERS" -lt 1 ] || [ "$ZONES" -lt 1 ]; then
  echo "restore check failed: empty users or zones" >&2
  exit 1
fi
