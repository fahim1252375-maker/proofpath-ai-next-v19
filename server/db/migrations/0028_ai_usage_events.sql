CREATE TABLE ai_usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conversation_id uuid REFERENCES conversations(id) ON DELETE SET NULL,
  provider text NOT NULL,
  model text NOT NULL,
  input_tokens integer,
  output_tokens integer,
  total_tokens integer,
  estimated_cost_usd numeric(12,8),
  status text NOT NULL CHECK(status IN ('completed','cancelled','error')),
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_usage_events_created_idx ON ai_usage_events(created_at DESC);
CREATE INDEX ai_usage_events_user_idx ON ai_usage_events(user_id,created_at DESC);
