# deploy/ — production (owners: Sabih, Sayeem for CI)

One EU VM (Hetzner Helsinki or CSC cPouta — decide in sprint 1) running docker compose with
three containers: the backend image, Postgres/PostGIS/h3 and Caddy (automatic HTTPS).
Photos, tiles, models and backups go to an S3-compatible bucket. Design: architecture doc §14.

**Status (2026-11-29): the database backup exists, the VM does not.** The demo runs on Vercel (API), Render (reasoning/push) and Supabase (Postgres), so `backups/` dumps the Supabase `public` schema nightly and restore-tests it ([.github/workflows/backup.yml](../.github/workflows/backup.yml)); it has not run against the real project yet. The rest of this file describes the original single-VM plan, where nothing exists yet: — no VM, domain, `docker-compose.prod.yml`,
`Caddyfile`, backup script or deploy workflow. The only deployment artifact in the repository is
the local [`../docker-compose.dev.yml`](../docker-compose.dev.yml).
[../docs/architecture.md](../docs/architecture.md) is the status of record.

Files to add here (sprint 3, D20):
* `docker-compose.prod.yml` — `api` (ghcr.io/…/bpa-backend:${TAG}), `db` (built from `../docker/postgres`), `caddy`
* `Caddyfile` — `api.<domain>` → `api:8000`
* `backup.sh` — nightly `pg_dump` to the bucket, 14 days kept; restore tested once per sprint

CI/CD: GitHub Actions on merge to `main` → build image → GHCR → SSH → `docker compose pull && up -d`
→ `alembic upgrade head` → hit `/health`. App binaries via EAS Build on tag `app-v*`.

Local development uses `../docker-compose.dev.yml` (Postgres + MinIO), not this folder.

## backups/ (Supabase)

* `backups/backup.sh` — `pg_dump --schema=public` in custom format to `BACKUP_BUCKET`, prunes files older than `BACKUP_RETENTION_DAYS` (default 14, never above the 30 days in [docs/privacy.md](../docs/privacy.md)).
* `backups/restore-test.sh` — restores the newest dump into `RESTORE_DATABASE_URL` and fails if `users` or `zones` is empty; refuses to run against the live `DATABASE_URL`.
* `backups/test/run.sh` — behaviour tests with fake `pg_dump`, `aws`, `pg_restore` and `psql`; run with `bash deploy/backups/test/run.sh`.
* Supabase's own daily backups (paid plans) are separate; this is the copy the team controls.

## ml/ (keep the free Render services awake)

* `ml/keep-warm.sh` — calls `GET $ML_SERVICE_URL/api/v1/ml/health` (retrying once) so Render's free plan does not sleep. A sleeping service makes the first photo analysis (60 s limit) or score (20 s) fail. It also calls `GET $REASONING_SERVICE_URL/health` for the reasoning service (alerts), which sleeps the same way. Both are checked even if one is down. Secrets: `ML_SERVICE_URL`, optional `ML_API_KEY`, `REASONING_SERVICE_URL`; at least one URL is required.
* `ml/test/run.sh` — behaviour tests with a fake `curl`; run with `bash deploy/ml/test/run.sh`.
* Run by [.github/workflows/ml-keep-warm.yml](../.github/workflows/ml-keep-warm.yml) every 10 minutes (a target, GitHub may delay it). It does nothing until the secrets exist.
