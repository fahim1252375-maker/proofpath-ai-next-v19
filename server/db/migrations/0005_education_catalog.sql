CREATE TABLE universities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  official_name text NOT NULL,
  country_code char(2) NOT NULL,
  city text,
  region text,
  institution_type text,
  website_url text,
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'in_review' CHECK (status IN ('draft', 'in_review', 'published', 'rejected')),
  verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('officially_verified', 'official_source_not_recent', 'secondary_source', 'unverified', 'unavailable')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX universities_catalog_idx ON universities(status, country_code, official_name);

CREATE TABLE academic_programs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  university_id uuid NOT NULL REFERENCES universities(id) ON DELETE CASCADE,
  official_title text NOT NULL,
  degree_level text NOT NULL,
  subject text NOT NULL,
  duration_months integer CHECK (duration_months IS NULL OR duration_months > 0),
  tuition_amount numeric(12,2) CHECK (tuition_amount IS NULL OR tuition_amount >= 0),
  tuition_currency char(3),
  tuition_period text CHECK (tuition_period IS NULL OR tuition_period IN ('year', 'semester', 'program')),
  application_url text,
  entry_year integer,
  status text NOT NULL DEFAULT 'in_review' CHECK (status IN ('draft', 'in_review', 'published', 'rejected')),
  verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('officially_verified', 'official_source_not_recent', 'secondary_source', 'unverified', 'unavailable')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((tuition_amount IS NULL) = (tuition_currency IS NULL))
);
CREATE INDEX academic_programs_catalog_idx ON academic_programs(status, degree_level, subject);
CREATE INDEX academic_programs_university_idx ON academic_programs(university_id, status);

CREATE TABLE university_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  university_id uuid REFERENCES universities(id) ON DELETE CASCADE,
  program_id uuid REFERENCES academic_programs(id) ON DELETE CASCADE,
  url text NOT NULL,
  title text NOT NULL,
  official_organization text,
  source_type text NOT NULL CHECK (source_type IN ('official', 'secondary')),
  freshness_status text NOT NULL DEFAULT 'unverified' CHECK (freshness_status IN ('officially_verified', 'official_source_not_recent', 'secondary_source', 'unverified', 'unavailable')),
  checked_at timestamptz,
  review_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(university_id, program_id) = 1)
);
CREATE INDEX university_sources_university_idx ON university_sources(university_id);
CREATE INDEX university_sources_program_idx ON university_sources(program_id);

CREATE TABLE admission_requirements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  university_id uuid REFERENCES universities(id) ON DELETE CASCADE,
  program_id uuid REFERENCES academic_programs(id) ON DELETE CASCADE,
  source_id uuid NOT NULL REFERENCES university_sources(id) ON DELETE RESTRICT,
  requirement_type text NOT NULL CHECK (requirement_type IN ('required', 'optional', 'recommended', 'unknown')),
  label text NOT NULL,
  value_text text,
  value_number numeric(12,4),
  unit text,
  entry_year integer,
  verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('officially_verified', 'official_source_not_recent', 'secondary_source', 'unverified', 'unavailable')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(university_id, program_id) = 1)
);
CREATE INDEX admission_requirements_university_idx ON admission_requirements(university_id, entry_year);
CREATE INDEX admission_requirements_program_idx ON admission_requirements(program_id, entry_year);

CREATE TABLE education_field_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  university_id uuid REFERENCES universities(id) ON DELETE CASCADE,
  program_id uuid REFERENCES academic_programs(id) ON DELETE CASCADE,
  field_name text NOT NULL,
  field_value text NOT NULL,
  source_id uuid NOT NULL REFERENCES university_sources(id) ON DELETE RESTRICT,
  entry_year integer,
  verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('officially_verified', 'official_source_not_recent', 'secondary_source', 'unverified', 'unavailable')),
  checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(university_id, program_id) = 1)
);
CREATE INDEX education_field_evidence_university_idx ON education_field_evidence(university_id, field_name);
CREATE INDEX education_field_evidence_program_idx ON education_field_evidence(program_id, field_name);
