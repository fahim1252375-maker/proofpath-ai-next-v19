CREATE TABLE scholarships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  organization text NOT NULL,
  country_code char(2),
  degree_level text NOT NULL,
  subject text,
  summary text NOT NULL DEFAULT '',
  funding_coverage text,
  award_amount numeric(12,2) CHECK (award_amount IS NULL OR award_amount >= 0),
  award_currency char(3),
  duration_months integer CHECK (duration_months IS NULL OR duration_months > 0),
  deadline date,
  application_url text,
  entry_year integer,
  status text NOT NULL DEFAULT 'in_review' CHECK (status IN ('draft', 'in_review', 'published', 'rejected')),
  verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('officially_verified', 'official_source_not_recent', 'secondary_source', 'unverified', 'unavailable')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((award_amount IS NULL) = (award_currency IS NULL))
);
CREATE INDEX scholarships_catalog_idx ON scholarships(status, country_code, degree_level, deadline);
CREATE INDEX scholarships_subject_idx ON scholarships(status, subject, title);

CREATE TABLE scholarship_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scholarship_id uuid NOT NULL REFERENCES scholarships(id) ON DELETE CASCADE,
  url text NOT NULL,
  title text NOT NULL,
  official_organization text,
  source_type text NOT NULL CHECK (source_type IN ('official', 'secondary')),
  freshness_status text NOT NULL DEFAULT 'unverified' CHECK (freshness_status IN ('officially_verified', 'official_source_not_recent', 'secondary_source', 'unverified', 'unavailable')),
  checked_at timestamptz,
  review_notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX scholarship_sources_scholarship_idx ON scholarship_sources(scholarship_id);

CREATE TABLE scholarship_requirements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scholarship_id uuid NOT NULL REFERENCES scholarships(id) ON DELETE CASCADE,
  source_id uuid NOT NULL REFERENCES scholarship_sources(id) ON DELETE RESTRICT,
  requirement_type text NOT NULL CHECK (requirement_type IN ('required', 'optional', 'recommended', 'unknown')),
  label text NOT NULL,
  value_text text,
  value_number numeric(12,4),
  unit text,
  entry_year integer,
  verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('officially_verified', 'official_source_not_recent', 'secondary_source', 'unverified', 'unavailable')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX scholarship_requirements_scholarship_idx ON scholarship_requirements(scholarship_id, entry_year);

CREATE TABLE scholarship_field_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scholarship_id uuid NOT NULL REFERENCES scholarships(id) ON DELETE CASCADE,
  source_id uuid NOT NULL REFERENCES scholarship_sources(id) ON DELETE RESTRICT,
  field_name text NOT NULL,
  field_value text NOT NULL,
  entry_year integer,
  verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('officially_verified', 'official_source_not_recent', 'secondary_source', 'unverified', 'unavailable')),
  checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX scholarship_field_evidence_scholarship_idx ON scholarship_field_evidence(scholarship_id, field_name);
