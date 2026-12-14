CREATE TABLE workspace_institution_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL UNIQUE REFERENCES customer_workspaces(id) ON DELETE CASCADE,
  institution_legal_name text NOT NULL CHECK (length(btrim(institution_legal_name)) BETWEEN 2 AND 200),
  country_code char(2) NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  official_website_url text NOT NULL CHECK (official_website_url ~ '^https://'),
  evidence_source_url text NOT NULL CHECK (evidence_source_url ~ '^https://'),
  registration_reference text CHECK (registration_reference IS NULL OR length(btrim(registration_reference))<=160),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','needs_information','verified','rejected')),
  submitted_by uuid REFERENCES users(id) ON DELETE SET NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  reviewer_note text,
  reviewed_source_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(workspace_id,id),
  CHECK ((status='pending' AND reviewed_at IS NULL AND reviewed_by IS NULL) OR (status<>'pending' AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL)),
  CHECK ((status='verified') = (reviewed_source_url IS NOT NULL AND reviewer_note IS NOT NULL AND length(btrim(reviewer_note))>=20))
);
CREATE INDEX workspace_institution_verifications_queue_idx ON workspace_institution_verifications(status,submitted_at) WHERE status='pending';

CREATE TABLE workspace_institution_verification_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  verification_id uuid NOT NULL,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN ('submitted','resubmitted','reviewed')),
  from_status text CHECK (from_status IS NULL OR from_status IN ('pending','needs_information','verified','rejected')),
  to_status text NOT NULL CHECK (to_status IN ('pending','needs_information','verified','rejected')),
  summary text NOT NULL DEFAULT '',
  source_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(workspace_id,verification_id) REFERENCES workspace_institution_verifications(workspace_id,id) ON DELETE CASCADE
);
CREATE INDEX workspace_institution_verification_events_history_idx ON workspace_institution_verification_events(workspace_id,verification_id,created_at,id);

CREATE FUNCTION guard_workspace_institution_verification() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM customer_workspaces WHERE id=NEW.workspace_id AND workspace_type='institution') THEN
    RAISE EXCEPTION 'Institution workspace required' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER workspace_institution_verifications_guard
  BEFORE INSERT OR UPDATE OF workspace_id ON workspace_institution_verifications
  FOR EACH ROW EXECUTE FUNCTION guard_workspace_institution_verification();

CREATE FUNCTION prevent_workspace_institution_verification_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' AND pg_trigger_depth()>1 THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'Institution verification history is append-only' USING ERRCODE='55000';
END;
$$;
CREATE TRIGGER workspace_institution_verification_events_append_only
  BEFORE UPDATE OR DELETE ON workspace_institution_verification_events
  FOR EACH ROW EXECUTE FUNCTION prevent_workspace_institution_verification_event_mutation();
