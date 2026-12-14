CREATE TABLE calendar_oauth_states (
  state_hash text PRIMARY KEY CHECK (state_hash ~ '^[a-f0-9]{64}$'),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('google','outlook')),
  code_verifier_ciphertext text NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX calendar_oauth_states_expiry_idx ON calendar_oauth_states(expires_at);

CREATE TABLE calendar_connections (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('google','outlook')),
  token_ciphertext text NOT NULL,
  granted_scopes text[] NOT NULL DEFAULT '{}',
  token_expires_at timestamptz NOT NULL,
  connected_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,provider)
);

CREATE TABLE calendar_task_event_links (
  user_id uuid NOT NULL,
  provider text NOT NULL CHECK (provider IN ('google','outlook')),
  task_id uuid NOT NULL,
  external_event_id text NOT NULL CHECK (length(external_event_id) BETWEEN 1 AND 1024),
  synced_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,provider,task_id),
  FOREIGN KEY(task_id,user_id) REFERENCES pathfinder_tasks(id,user_id) ON DELETE CASCADE
);
CREATE INDEX calendar_task_event_links_owner_idx ON calendar_task_event_links(user_id,provider);
