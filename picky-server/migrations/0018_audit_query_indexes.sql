-- Up Migration
-- The admin audit screen filters by exact target (deep links from a report or an
-- account), action and request id. Only created_at and actor_id were indexed, so
-- those filters scanned the table as the log grew.

CREATE INDEX IF NOT EXISTS audit_log_target_ix
  ON audit_log (target_type, target_id, created_at DESC);

CREATE INDEX IF NOT EXISTS audit_log_action_ix
  ON audit_log (action, created_at DESC);

CREATE INDEX IF NOT EXISTS audit_log_request_ix
  ON audit_log (request_id)
  WHERE request_id IS NOT NULL;

-- Down Migration
DROP INDEX IF EXISTS audit_log_request_ix;
DROP INDEX IF EXISTS audit_log_action_ix;
DROP INDEX IF EXISTS audit_log_target_ix;
