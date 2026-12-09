-- Slice 5: private document vault, writing studio, application timeline and readiness.
ALTER TABLE applications ADD COLUMN IF NOT EXISTS country_code char(2);
ALTER TABLE applications ADD COLUMN IF NOT EXISTS programme_name text;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS intake text;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS application_deadline date;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS portal_url text;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS eligibility_status text NOT NULL DEFAULT 'unknown';
ALTER TABLE applications ADD COLUMN IF NOT EXISTS interview_status text NOT NULL DEFAULT 'not_started';
ALTER TABLE applications ADD COLUMN IF NOT EXISTS decision_status text NOT NULL DEFAULT 'pending';
ALTER TABLE applications ADD COLUMN IF NOT EXISTS offer_details jsonb NOT NULL DEFAULT '{}';
ALTER TABLE applications ADD COLUMN IF NOT EXISTS scholarship_connection uuid;
ALTER TABLE applications DROP CONSTRAINT IF EXISTS applications_status_check;
ALTER TABLE applications ADD CONSTRAINT applications_status_check CHECK(status IN ('interested','researching','preparing','ready_to_apply','submitted','under_review','interview','conditional_offer','unconditional_offer','rejected','withdrawn','decided'));
CREATE INDEX IF NOT EXISTS applications_user_status_idx ON applications(user_id,status,updated_at DESC);

CREATE TABLE IF NOT EXISTS student_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_name text NOT NULL CHECK(length(file_name) BETWEEN 1 AND 180),
  category text NOT NULL CHECK(category IN ('passport','national_id','ssc_certificate','hsc_certificate','transcript','bachelors_document','english_test','recommendation_letter','cv','sop','motivation_letter','research_document','financial_document','scholarship_document','admission_letter','visa_document','other')),
  mime_type text NOT NULL,
  size_bytes integer NOT NULL CHECK(size_bytes >= 0 AND size_bytes <= 5242880),
  sha256 text NOT NULL,
  content bytea NOT NULL,
  expires_at date,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS student_documents_owner_idx ON student_documents(user_id,deleted_at,created_at DESC);
CREATE INDEX IF NOT EXISTS student_documents_expiry_idx ON student_documents(user_id,expires_at) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS student_document_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES student_documents(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  size_bytes integer NOT NULL,
  sha256 text NOT NULL,
  content bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS student_document_versions_owner_idx ON student_document_versions(user_id,document_id,created_at DESC);

CREATE TABLE IF NOT EXISTS document_extractions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES student_documents(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'manual',
  status text NOT NULL DEFAULT 'manual_required' CHECK(status IN ('queued','processing','needs_confirmation','confirmed','manual_required','failed')),
  fields jsonb NOT NULL DEFAULT '{}',
  confidence numeric(5,4),
  uncertainties jsonb NOT NULL DEFAULT '[]',
  provenance jsonb NOT NULL DEFAULT '{}',
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS document_extractions_owner_idx ON document_extractions(user_id,document_id,created_at DESC);

CREATE TABLE IF NOT EXISTS writing_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK(length(title) BETWEEN 1 AND 160),
  document_type text NOT NULL CHECK(document_type IN ('sop','personal_statement','motivation_letter','scholarship_essay','academic_statement','research_proposal','study_plan','university_essay','admissions_email','professor_outreach')),
  content text NOT NULL DEFAULT '',
  word_limit integer CHECK(word_limit IS NULL OR word_limit BETWEEN 1 AND 100000),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS writing_documents_owner_idx ON writing_documents(user_id,archived_at,updated_at DESC);

CREATE TABLE IF NOT EXISTS writing_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  writing_id uuid NOT NULL REFERENCES writing_documents(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  version_name text NOT NULL DEFAULT 'Autosave',
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS writing_versions_owner_idx ON writing_versions(user_id,writing_id,created_at DESC);

CREATE TABLE IF NOT EXISTS application_documents (
  application_id uuid NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES student_documents(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  required boolean NOT NULL DEFAULT false,
  submitted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(application_id,document_id)
);
CREATE INDEX IF NOT EXISTS application_documents_owner_idx ON application_documents(user_id,application_id);

CREATE TABLE IF NOT EXISTS application_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  from_status text,
  to_status text,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS application_events_owner_idx ON application_events(user_id,application_id,created_at DESC);

CREATE TABLE IF NOT EXISTS readiness_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  application_id uuid REFERENCES applications(id) ON DELETE CASCADE,
  status text NOT NULL CHECK(status IN ('READY','NEEDS_ATTENTION','INCOMPLETE','NOT_ESTABLISHED')),
  completed jsonb NOT NULL DEFAULT '[]',
  missing jsonb NOT NULL DEFAULT '[]',
  unverified jsonb NOT NULL DEFAULT '[]',
  conflicts jsonb NOT NULL DEFAULT '[]',
  next_steps jsonb NOT NULL DEFAULT '[]',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS readiness_assessments_owner_idx ON readiness_assessments(user_id,created_at DESC);

ALTER TABLE applications ADD CONSTRAINT applications_scholarship_fk FOREIGN KEY (scholarship_connection) REFERENCES scholarships(id) ON DELETE SET NULL;
