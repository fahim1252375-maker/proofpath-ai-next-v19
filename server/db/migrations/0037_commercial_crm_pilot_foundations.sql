-- Non-operational commercial foundations. No payment provider is connected,
-- no prices are set, and no paid plan can be activated by this migration.
CREATE TABLE IF NOT EXISTS subscription_plans (
  code text PRIMARY KEY CHECK (code ~ '^[a-z][a-z0-9_]{1,40}$'),
  name text NOT NULL,
  status text NOT NULL CHECK (status IN ('available','proposed','retired')),
  is_permanent boolean NOT NULL DEFAULT false,
  billing_interval text NOT NULL DEFAULT 'none' CHECK (billing_interval IN ('none','monthly','annual')),
  price_amount numeric(12,2) CHECK (price_amount IS NULL OR price_amount >= 0),
  price_currency char(3),
  entitlements jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((price_amount IS NULL) = (price_currency IS NULL)),
  CHECK (NOT is_permanent OR (billing_interval='none' AND price_amount IS NULL))
);

INSERT INTO subscription_plans(code,name,status,is_permanent,billing_interval,entitlements) VALUES
  ('free_student','Free Student','available',true,'none','{"catalogue":"basic","pathway":"basic","ai":"limited","comparison":"limited"}'::jsonb),
  ('premium_student','Premium Student','proposed',false,'monthly','{"guidance":"expanded","ai":"expanded","comparison":"advanced","planning":"personalized"}'::jsonb),
  ('agency_counsellor','Agency / Counsellor','proposed',false,'monthly','{"student_management":true,"application_oversight":true,"reporting":true,"team":true}'::jsonb),
  ('institution_enterprise','Institution / Enterprise','proposed',false,'annual','{"institutional_workspace":true,"verified_profiles":true,"analytics":true,"administration":true}'::jsonb)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS user_subscriptions (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  plan_code text NOT NULL REFERENCES subscription_plans(code) ON DELETE RESTRICT,
  status text NOT NULL CHECK (status IN ('active','pending','past_due','grace','cancelled','expired')),
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  renews_at timestamptz,
  grace_until timestamptz,
  cancelled_at timestamptz,
  provider text CHECK (provider IS NULL OR provider IN ('sslcommerz','bkash','nagad','other')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR ends_at >= starts_at),
  CHECK (renews_at IS NULL OR renews_at >= starts_at)
);
CREATE INDEX IF NOT EXISTS user_subscriptions_plan_status_idx ON user_subscriptions(plan_code,status);

CREATE TABLE IF NOT EXISTS subscription_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN ('started','changed','renewed','grace_started','cancelled','expired','payment_failed','payment_succeeded','refunded')),
  from_plan_code text,
  to_plan_code text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS subscription_events_user_created_idx ON subscription_events(user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS billing_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_code text REFERENCES subscription_plans(code) ON DELETE RESTRICT,
  provider text NOT NULL CHECK (provider IN ('sslcommerz','bkash','nagad','other','synthetic')),
  provider_reference text,
  provider_event_id text,
  idempotency_key text NOT NULL UNIQUE,
  transaction_type text NOT NULL CHECK (transaction_type IN ('checkout','renewal','refund','adjustment')),
  status text NOT NULL CHECK (status IN ('pending','succeeded','failed','refunded')),
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  currency char(3) NOT NULL,
  invoice_number text,
  payload_sha256 char(64),
  occurred_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (payload_sha256 IS NULL OR payload_sha256 ~ '^[0-9a-f]{64}$')
);
CREATE UNIQUE INDEX IF NOT EXISTS billing_transactions_provider_event_unique
  ON billing_transactions(provider,provider_event_id) WHERE provider_event_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS billing_transactions_user_created_idx ON billing_transactions(user_id,created_at DESC);

-- Public business enquiries live in the existing contact inbox and create a
-- corresponding CRM lead. The lead stores no second copy of names or emails.
CREATE TABLE IF NOT EXISTS crm_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_message_id uuid NOT NULL UNIQUE REFERENCES contact_messages(id) ON DELETE CASCADE,
  segment text NOT NULL CHECK (segment IN ('student','university','agency','partnership')),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','qualified','meeting','proposal','pilot','converted','lost')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high')),
  source text NOT NULL DEFAULT 'public_website' CHECK (source IN ('public_website','registration','student_workspace','referral','other')),
  organization_name text,
  assigned_to uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crm_leads_pipeline_idx ON crm_leads(segment,status,created_at DESC);
CREATE INDEX IF NOT EXISTS crm_leads_assignee_idx ON crm_leads(assigned_to,status,created_at DESC);

CREATE TABLE IF NOT EXISTS crm_lead_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES crm_leads(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  activity_type text NOT NULL CHECK (activity_type IN ('note','call','meeting','email','stage_change','system')),
  content text NOT NULL CHECK (length(content) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crm_lead_activities_timeline_idx ON crm_lead_activities(lead_id,created_at DESC);

CREATE TABLE IF NOT EXISTS crm_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES crm_leads(id) ON DELETE CASCADE,
  assigned_to uuid REFERENCES users(id) ON DELETE SET NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (length(title) BETWEEN 2 AND 180),
  due_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crm_tasks_due_idx ON crm_tasks(assigned_to,due_at) WHERE completed_at IS NULL;

CREATE TABLE IF NOT EXISTS pilot_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  audience text NOT NULL CHECK (audience IN ('student','agency','university')),
  product_area text NOT NULL CHECK (product_area IN ('onboarding','discovery','scholarships','pathway','comparison','applications','copilot','counselling','data_quality','reporting','other')),
  rating smallint CHECK (rating IS NULL OR rating BETWEEN 1 AND 5),
  comment text NOT NULL DEFAULT '' CHECK (length(comment) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pilot_feedback_created_idx ON pilot_feedback(created_at DESC);

-- Every existing and future account starts on the permanent, zero-price Free plan.
INSERT INTO user_subscriptions(user_id,plan_code,status)
SELECT id,'free_student','active' FROM users
ON CONFLICT (user_id) DO NOTHING;

CREATE OR REPLACE FUNCTION proofpath_assign_free_subscription() RETURNS trigger AS $$
BEGIN
  INSERT INTO user_subscriptions(user_id,plan_code,status)
  VALUES(NEW.id,'free_student','active') ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS users_assign_free_subscription ON users;
CREATE TRIGGER users_assign_free_subscription
AFTER INSERT ON users
FOR EACH ROW EXECUTE FUNCTION proofpath_assign_free_subscription();

-- Expand existing contact categories without changing any stored messages.
ALTER TABLE contact_messages DROP CONSTRAINT IF EXISTS contact_messages_category_check;
ALTER TABLE contact_messages ADD CONSTRAINT contact_messages_category_check
  CHECK (category IN ('product','account','privacy','feedback','student','university','agency','partnership','demo'));

INSERT INTO subscription_events(user_id,event_type,to_plan_code,metadata)
SELECT s.user_id,'started',s.plan_code,'{"source":"permanent_free_plan_migration"}'::jsonb
FROM user_subscriptions s
WHERE NOT EXISTS (SELECT 1 FROM subscription_events e WHERE e.user_id=s.user_id);

CREATE OR REPLACE FUNCTION proofpath_record_subscription_event() RETURNS trigger AS $$
DECLARE kind text;
BEGIN
  IF TG_OP='INSERT' THEN
    kind := 'started';
  ELSIF NEW.plan_code IS DISTINCT FROM OLD.plan_code THEN
    kind := 'changed';
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    kind := CASE NEW.status
      WHEN 'grace' THEN 'grace_started'
      WHEN 'cancelled' THEN 'cancelled'
      WHEN 'expired' THEN 'expired'
      WHEN 'past_due' THEN 'payment_failed'
      WHEN 'active' THEN 'payment_succeeded'
      ELSE 'changed'
    END;
  ELSIF NEW.renews_at IS DISTINCT FROM OLD.renews_at AND NEW.status='active' THEN
    kind := 'renewed';
  ELSE
    RETURN NEW;
  END IF;
  INSERT INTO subscription_events(user_id,event_type,from_plan_code,to_plan_code,metadata)
  VALUES(NEW.user_id,kind,CASE WHEN TG_OP='UPDATE' THEN OLD.plan_code ELSE NULL END,NEW.plan_code,jsonb_build_object('status',NEW.status,'provider',NEW.provider));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS user_subscriptions_record_event ON user_subscriptions;
CREATE TRIGGER user_subscriptions_record_event
AFTER INSERT OR UPDATE ON user_subscriptions
FOR EACH ROW EXECUTE FUNCTION proofpath_record_subscription_event();
