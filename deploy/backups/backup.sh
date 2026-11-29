#!/usr/bin/env bash
# Nightly logical backup of the Supabase Postgres database to an S3-compatible bucket.
#   DATABASE_URL           connection string (use the direct or session-pooler URL, not the transaction pooler)
#   BACKUP_BUCKET          s3://bucket/prefix (Supabase Storage S3 works; set AWS_ENDPOINT_URL for it)
#   BACKUP_RETENTION_DAYS  days to keep (default 14; docs/privacy.md allows at most 30)
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${BACKUP_BUCKET:?BACKUP_BUCKET is required}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
if [ "$RETENTION_DAYS" -gt 30 ]; then
  echo "BACKUP_RETENTION_DAYS must be 30 or less (docs/privacy.md)" >&2
  exit 1
fi
BUCKET="${BACKUP_BUCKET%/}"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
NAME="picky-$(date -u +%Y%m%dT%H%M%SZ).dump"

# Only our own schema: Supabase owns auth, storage and the extension schemas.
pg_dump --dbname="$DATABASE_URL" --schema=public --format=custom \
  --no-owner --no-privileges --file="$WORK/$NAME"
aws s3 cp "$WORK/$NAME" "$BUCKET/$NAME" --only-show-errors
echo "uploaded $NAME"

# Names sort by time, so a string comparison against the cutoff is enough.
if CUTOFF="$(date -u -d "$RETENTION_DAYS days ago" +%Y%m%dT%H%M%SZ 2>/dev/null)"; then :;
else CUTOFF="$(date -u -v-"${RETENTION_DAYS}"d +%Y%m%dT%H%M%SZ)"; fi
{ aws s3 ls "$BUCKET/" | awk '{print $4}' | grep -E '^picky-[0-9]{8}T[0-9]{6}Z\.dump$' || true; } | while read -r key; do
  stamp="${key#picky-}"; stamp="${stamp%.dump}"
  if [[ "$stamp" < "$CUTOFF" ]]; then
    aws s3 rm "$BUCKET/$key" --only-show-errors
    echo "pruned $key"
  fi
done
