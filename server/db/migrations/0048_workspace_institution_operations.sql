-- Private, institution-entered workspace operations. These records are not
-- verified, connected to public catalogue tables, or published to students.
CREATE TABLE workspace_institution_programmes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES customer_workspaces(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 2 AND 200),
  award_level text CHECK (award_level IS NULL OR length(btrim(award_level))<=80),
  subject_area text CHECK (subject_area IS NULL OR length(btrim(subject_area))<=160),
  campus text CHECK (campus IS NULL OR length(btrim(campus))<=160),
  intake text CHECK (intake IS NULL OR length(btrim(intake))<=100),
  duration_text text CHECK (duration_text IS NULL OR length(btrim(duration_text))<=100),
  teaching_language text CHECK (teaching_language IS NULL OR length(btrim(teaching_language))<=80),
  tuition_amount numeric(14,2) CHECK (tuition_amount IS NULL OR tuition_amount>=0),
  tuition_currency char(3) CHECK (tuition_currency IS NULL OR tuition_currency ~ '^[A-Z]{3}$'),
  application_deadline date,
  source_url text CHECK (source_url IS NULL OR (source_url ~ '^https://[^/]+/' AND source_url !~ '^https://[^/]*@')),
  lifecycle text NOT NULL DEFAULT 'draft' CHECK (lifecycle IN ('draft','accepting_enquiries','closed')),
  verification_status text NOT NULL DEFAULT 'institution_entered_unverified' CHECK (verification_status='institution_entered_unverified'),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workspace_institution_programmes_workspace_id_id_key UNIQUE(workspace_id,id),
  CHECK ((tuition_amount IS NULL)=(tuition_currency IS NULL))
);
CREATE INDEX workspace_institution_programmes_lifecycle_idx ON workspace_institution_programmes(workspace_id,lifecycle,created_at DESC);

CREATE TABLE workspace_institution_enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES customer_workspaces(id) ON DELETE CASCADE,
  programme_id uuid,
  contact_name text NOT NULL CHECK (length(btrim(contact_name)) BETWEEN 2 AND 160),
  contact_email text CHECK (contact_email IS NULL OR (contact_email=lower(btrim(contact_email)) AND length(contact_email)<=254)),
  country_code char(2) CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$'),
  message text NOT NULL DEFAULT '' CHECK (length(message)<=2500),
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('institution_website','event','referral','manual','other')),
  contact_permission text NOT NULL DEFAULT 'unconfirmed' CHECK (contact_permission IN ('unconfirmed','requested_contact','do_not_contact')),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','responded','qualified','application_started','closed','withdrawn')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workspace_institution_enquiries_workspace_id_id_key UNIQUE(workspace_id,id),
  FOREIGN KEY(workspace_id,programme_id) REFERENCES workspace_institution_programmes(workspace_id,id) ON DELETE SET NULL (programme_id)
);
CREATE INDEX workspace_institution_enquiries_status_idx ON workspace_institution_enquiries(workspace_id,status,created_at DESC);
CREATE INDEX workspace_institution_enquiries_programme_idx ON workspace_institution_enquiries(workspace_id,programme_id,created_at DESC);

CREATE TABLE workspace_institution_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES customer_workspaces(id) ON DELETE CASCADE,
  enquiry_id uuid NOT NULL,
  programme_id uuid,
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received','screening','offer_made','accepted','declined','enrolled','withdrawn')),
  decision_notes text NOT NULL DEFAULT '' CHECK (length(decision_notes)<=2500),
  submitted_at timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workspace_institution_applications_workspace_id_id_key UNIQUE(workspace_id,id),
  CONSTRAINT workspace_institution_applications_enquiry_unique UNIQUE(workspace_id,enquiry_id),
  FOREIGN KEY(workspace_id,enquiry_id) REFERENCES workspace_institution_enquiries(workspace_id,id) ON DELETE CASCADE,
  FOREIGN KEY(workspace_id,programme_id) REFERENCES workspace_institution_programmes(workspace_id,id) ON DELETE SET NULL (programme_id)
);
CREATE INDEX workspace_institution_applications_status_idx ON workspace_institution_applications(workspace_id,status,updated_at DESC);

CREATE FUNCTION guard_workspace_institution_record() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target_type text; target_status text;
BEGIN
  SELECT workspace_type,status INTO target_type,target_status FROM customer_workspaces WHERE id=NEW.workspace_id;
  IF NOT FOUND OR target_type<>'institution' OR target_status<>'active' THEN
    RAISE EXCEPTION 'Active institution workspace required' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER workspace_institution_programmes_guard
  BEFORE INSERT OR UPDATE OF workspace_id ON workspace_institution_programmes
  FOR EACH ROW EXECUTE FUNCTION guard_workspace_institution_record();
CREATE TRIGGER workspace_institution_enquiries_guard
  BEFORE INSERT OR UPDATE OF workspace_id ON workspace_institution_enquiries
  FOR EACH ROW EXECUTE FUNCTION guard_workspace_institution_record();
CREATE TRIGGER workspace_institution_applications_guard
  BEFORE INSERT OR UPDATE OF workspace_id ON workspace_institution_applications
  FOR EACH ROW EXECUTE FUNCTION guard_workspace_institution_record();
