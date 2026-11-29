-- Up Migration
-- The last status each operations check notified, so a restart or a short
-- cooldown does not repeat an unchanged alert. Delivery evidence lives in the
-- append-only audit_log, not here.

CREATE TABLE ops_alert_state (
  check_id text PRIMARY KEY,
  status text NOT NULL CHECK (status IN ('ok', 'warn', 'fail')),
  last_value text,
  notified_status text CHECK (notified_status IN ('ok', 'warn', 'fail')),
  notified_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE ops_alert_state ENABLE ROW LEVEL SECURITY;

-- Down Migration
DROP TABLE ops_alert_state;
