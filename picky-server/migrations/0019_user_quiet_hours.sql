-- Up Migration
-- Per-user quiet hours for push notifications (feature 6.7).
-- Whole hours 0–23 in Europe/Helsinki; both NULL disables quiet hours.

ALTER TABLE users
  ADD COLUMN quiet_hours_start smallint DEFAULT 21
    CHECK (quiet_hours_start IS NULL OR quiet_hours_start BETWEEN 0 AND 23),
  ADD COLUMN quiet_hours_end smallint DEFAULT 7
    CHECK (quiet_hours_end IS NULL OR quiet_hours_end BETWEEN 0 AND 23),
  ADD CONSTRAINT users_quiet_hours_pair
    CHECK (
      (quiet_hours_start IS NULL AND quiet_hours_end IS NULL)
      OR (
        quiet_hours_start IS NOT NULL
        AND quiet_hours_end IS NOT NULL
        AND quiet_hours_start <> quiet_hours_end
      )
    );

-- Down Migration
ALTER TABLE users
  DROP CONSTRAINT IF EXISTS users_quiet_hours_pair,
  DROP COLUMN IF EXISTS quiet_hours_end,
  DROP COLUMN IF EXISTS quiet_hours_start;
