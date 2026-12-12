-- Consent is granted separately from workspace membership. Store each grant
-- and withdrawal as an immutable event; no agency or institution user can act
-- for the student. Identity deletion removes the subject's consent ledger.
CREATE TABLE workspace_student_consent_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sequence_no bigserial NOT NULL UNIQUE,
  workspace_id uuid NOT NULL REFERENCES customer_workspaces(id) ON DELETE CASCADE,
  student_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL,
  actor_user_id uuid,
  action text NOT NULL CHECK (action IN ('grant','withdraw')),
  scopes text[] NOT NULL CHECK (
    cardinality(scopes) BETWEEN 1 AND 5 AND
    scopes <@ ARRAY['profile_summary','applications','tasks','document_status','pathfinder_progress']::text[]
  ),
  notice_version text NOT NULL CHECK (length(btrim(notice_version)) BETWEEN 1 AND 40),
  notice_sha256 char(64) NOT NULL CHECK (notice_sha256 ~ '^[0-9a-f]{64}$'),
  -- Immutable lineage pointer; intentionally not a cascading foreign key.
  supersedes_consent_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX workspace_student_consent_latest_idx ON workspace_student_consent_ledger(membership_id,sequence_no DESC);
CREATE INDEX workspace_student_consent_actor_idx ON workspace_student_consent_ledger(actor_user_id,created_at DESC);

CREATE FUNCTION prevent_workspace_consent_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Explicit account/workspace deletion remains possible while individual
  -- consent changes are otherwise immutable.
  IF TG_OP='DELETE' AND pg_trigger_depth()>1 THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'Student consent history is append-only; withdrawal requires a new event' USING ERRCODE='55000';
END;
$$;
CREATE TRIGGER workspace_student_consent_append_only BEFORE UPDATE OR DELETE ON workspace_student_consent_ledger
  FOR EACH ROW EXECUTE FUNCTION prevent_workspace_consent_mutation();
