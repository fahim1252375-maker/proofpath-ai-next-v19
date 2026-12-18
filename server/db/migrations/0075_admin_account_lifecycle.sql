ALTER TABLE users
  ADD COLUMN account_status text NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('active','suspended'));

CREATE INDEX users_account_status_role_idx
  ON users(account_status,role,created_at DESC);
