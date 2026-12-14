CREATE TABLE data_retention_policies (
  policy_key text PRIMARY KEY CHECK (policy_key IN ('student_account','agency_workspace','institution_workspace','crm_lead','document','communication','consent_record')),
  data_classification text NOT NULL CHECK (data_classification IN ('public','internal','confidential','sensitive')),
  retention_days integer CHECK (retention_days BETWEEN 1 AND 36500),
  enabled boolean NOT NULL DEFAULT false,
  legal_basis_reference text,
  approved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT enabled OR (retention_days IS NOT NULL AND approved_by IS NOT NULL AND approved_at IS NOT NULL AND legal_basis_reference IS NOT NULL AND length(btrim(legal_basis_reference))>=8))
);

CREATE TABLE data_retention_holds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_type text NOT NULL CHECK (subject_type IN ('user','workspace','document','crm_lead')),
  subject_id uuid NOT NULL,
  scope text NOT NULL CHECK (scope IN ('all','documents','communications','crm','workspace')),
  reason_reference text NOT NULL CHECK (length(btrim(reason_reference)) BETWEEN 8 AND 240),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  released_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  released_at timestamptz
);
CREATE UNIQUE INDEX data_retention_active_hold_unique ON data_retention_holds(subject_type,subject_id,scope) WHERE released_at IS NULL;
CREATE INDEX data_retention_holds_subject_idx ON data_retention_holds(subject_type,subject_id) WHERE released_at IS NULL;

CREATE TABLE data_retention_audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  policy_key text REFERENCES data_retention_policies(policy_key) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN ('policy_configured','policy_approved','hold_created','hold_released','dry_run')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX data_retention_audit_history_idx ON data_retention_audit_events(created_at DESC);

CREATE TABLE data_deletion_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_type text NOT NULL,
  subject_id_hash char(64) NOT NULL CHECK (subject_id_hash ~ '^[0-9a-f]{64}$'),
  scope text NOT NULL,
  evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  completed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX data_deletion_evidence_completed_idx ON data_deletion_evidence(completed_at DESC);
