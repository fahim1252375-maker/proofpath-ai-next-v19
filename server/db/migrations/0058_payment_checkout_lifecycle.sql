CREATE TABLE payment_checkout_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id uuid NOT NULL UNIQUE REFERENCES billing_transactions(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider='sslcommerz'),
  transaction_reference text NOT NULL UNIQUE,
  order_reference text NOT NULL UNIQUE,
  provider_session_key text,
  provider_validation_id text UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','validated','failed','cancelled','expired','refunded')),
  expires_at timestamptz NOT NULL,
  validated_at timestamptz,
  failure_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status='validated')=(validated_at IS NOT NULL))
);
CREATE INDEX payment_checkout_pending_idx ON payment_checkout_sessions(expires_at,created_at) WHERE status IN ('pending','processing');
CREATE INDEX payment_checkout_user_idx ON payment_checkout_sessions(user_id,created_at DESC);

CREATE TABLE payment_provider_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL CHECK (provider='sslcommerz'),
  event_key text NOT NULL,
  transaction_id uuid REFERENCES billing_transactions(id) ON DELETE RESTRICT,
  payload_sha256 char(64) NOT NULL CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
  outcome text NOT NULL CHECK (outcome IN ('accepted','duplicate','rejected','unavailable')),
  error_code text,
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider,event_key)
);
CREATE INDEX payment_provider_events_transaction_idx ON payment_provider_events(transaction_id,received_at DESC);

CREATE TABLE payment_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id uuid NOT NULL UNIQUE REFERENCES billing_transactions(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invoice_number text NOT NULL UNIQUE,
  status text NOT NULL CHECK (status IN ('issued','void','refunded')),
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  currency char(3) NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  voided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payment_invoices_user_idx ON payment_invoices(user_id,issued_at DESC);

CREATE TABLE payment_audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  transaction_id uuid REFERENCES billing_transactions(id) ON DELETE SET NULL,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payment_audit_transaction_idx ON payment_audit_events(transaction_id,created_at DESC);
