/**
 * CREATE INDEX CONCURRENTLY cannot run inside a transaction, and node-pg-migrate
 * runs SQL migrations inside its batch transaction. A JS migration can opt out
 * with pgm.noTransaction(); each pgm.sql() call is then sent as its own
 * statement, outside any transaction block.
 *
 * A failed concurrent build leaves an INVALID index behind. Drop it concurrently
 * and rerun; the migration intentionally does not use IF NOT EXISTS, so an
 * invalid leftover fails loudly instead of being treated as done.
 */

exports.up = (pgm) => {
  pgm.noTransaction();
  pgm.sql(`CREATE INDEX CONCURRENTLY audit_log_target_ix
  ON audit_log (target_type, target_id, created_at DESC)`);
  pgm.sql(`CREATE INDEX CONCURRENTLY audit_log_action_ix
  ON audit_log (action, created_at DESC)`);
  pgm.sql(`CREATE INDEX CONCURRENTLY audit_log_request_ix
  ON audit_log (request_id)
  WHERE request_id IS NOT NULL`);
};

exports.down = (pgm) => {
  pgm.noTransaction();
  pgm.sql('DROP INDEX CONCURRENTLY IF EXISTS audit_log_request_ix');
  pgm.sql('DROP INDEX CONCURRENTLY IF EXISTS audit_log_action_ix');
  pgm.sql('DROP INDEX CONCURRENTLY IF EXISTS audit_log_target_ix');
};
