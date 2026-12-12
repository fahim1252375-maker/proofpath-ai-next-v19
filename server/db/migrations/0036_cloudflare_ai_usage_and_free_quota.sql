ALTER TABLE ai_usage_events
  ADD COLUMN neurons_used numeric(16,6);

CREATE TABLE ai_daily_neuron_usage (
  quota_date date PRIMARY KEY,
  reserved_neurons numeric(16,6) NOT NULL DEFAULT 0 CHECK (reserved_neurons >= 0),
  used_neurons numeric(16,6) NOT NULL DEFAULT 0 CHECK (used_neurons >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
