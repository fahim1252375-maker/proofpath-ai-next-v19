-- Per-account worker retry state contains operational counters and error
-- codes only. Account deletion removes the row with the rest of account data.
CREATE TABLE notification_generation_state (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  next_retry_at timestamptz,
  last_error_code text CHECK (last_error_code IS NULL OR length(last_error_code)<=40),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((attempt_count=0 AND last_error_code IS NULL AND next_retry_at IS NULL) OR attempt_count>0)
);
CREATE INDEX notification_generation_state_retry_idx ON notification_generation_state(next_retry_at) WHERE next_retry_at IS NOT NULL;
