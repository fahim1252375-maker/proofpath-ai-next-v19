-- Phase 2H Phase C: additive global catalogue architecture.
-- Existing catalogue tables and published/user data remain intact.

CREATE TABLE university_aliases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  university_id uuid NOT NULL REFERENCES universities(id) ON DELETE CASCADE,
  alias text NOT NULL CHECK (length(btrim(alias)) > 0),
  alias_type text NOT NULL DEFAULT 'alternate_name' CHECK (alias_type IN ('alternate_name','former_name','local_name','transliteration','acronym','other')),
  source_id uuid REFERENCES university_sources(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (university_id, alias)
);
CREATE INDEX university_aliases_lookup_idx ON university_aliases(lower(alias));

CREATE TABLE university_external_identifiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  university_id uuid NOT NULL REFERENCES universities(id) ON DELETE CASCADE,
  scheme text NOT NULL CHECK (length(btrim(scheme)) > 0),
  jurisdiction_code char(2),
  identifier text NOT NULL CHECK (length(btrim(identifier)) > 0),
  source_id uuid REFERENCES university_sources(id) ON DELETE RESTRICT,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (scheme, jurisdiction_code, identifier)
);
CREATE INDEX university_external_identifiers_university_idx ON university_external_identifiers(university_id);

-- One umbrella scholarship may expose distinct degree-level tracks and destination scopes.
CREATE TABLE scholarship_tracks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scholarship_id uuid NOT NULL REFERENCES scholarships(id) ON DELETE CASCADE,
  track_name text NOT NULL,
  degree_level text NOT NULL CHECK (degree_level IN ('undergraduate','masters','doctorate','one_tier','postdoctoral','other','unknown')),
  provider_category text NOT NULL DEFAULT 'unknown' CHECK (provider_category IN ('government','bilateral','university','intergovernmental','foundation','private','regional','other','unknown')),
  award_basis text NOT NULL DEFAULT 'unknown' CHECK (award_basis IN ('merit','need','need_merit','research','tuition_waiver','other','unknown')),
  destination_scope text NOT NULL DEFAULT 'unknown' CHECK (destination_scope IN ('worldwide','selected','unknown')),
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (scholarship_id, degree_level, track_name)
);
CREATE INDEX scholarship_tracks_filter_idx ON scholarship_tracks(degree_level, provider_category, award_basis);
CREATE INDEX scholarship_tracks_scholarship_idx ON scholarship_tracks(scholarship_id);

CREATE TABLE scholarship_track_destinations (
  track_id uuid NOT NULL REFERENCES scholarship_tracks(id) ON DELETE CASCADE,
  country_code char(2) NOT NULL CHECK (country_code = upper(country_code)),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (track_id, country_code)
);
CREATE INDEX scholarship_track_destinations_country_idx ON scholarship_track_destinations(country_code, track_id);

-- A cycle is a dated/identified application round for one degree-level track.
CREATE TABLE scholarship_cycles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  track_id uuid NOT NULL REFERENCES scholarship_tracks(id) ON DELETE CASCADE,
  cycle_code text NOT NULL CHECK (length(btrim(cycle_code)) > 0),
  academic_year text,
  entry_year integer CHECK (entry_year IS NULL OR entry_year BETWEEN 1900 AND 2200),
  cycle_status text NOT NULL DEFAULT 'unknown' CHECK (cycle_status IN ('announced','upcoming','open','closed','cancelled','unknown')),
  application_opens_at timestamptz,
  application_closes_at timestamptz,
  deadline_timezone text,
  local_deadline_text text,
  deadline_state text NOT NULL DEFAULT 'unknown' CHECK (deadline_state IN ('published','unannounced','rolling','unknown')),
  application_url text,
  source_id uuid NOT NULL REFERENCES scholarship_sources(id) ON DELETE RESTRICT,
  verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('officially_verified','official_source_not_recent','secondary_source','unverified','unavailable')),
  checked_at timestamptz,
  next_review_at timestamptz,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (track_id, cycle_code),
  CHECK (application_opens_at IS NULL OR application_closes_at IS NULL OR application_opens_at <= application_closes_at),
  CHECK (deadline_state <> 'published' OR application_closes_at IS NOT NULL),
  CHECK (deadline_state <> 'unannounced' OR application_closes_at IS NULL)
);
CREATE INDEX scholarship_cycles_track_status_idx ON scholarship_cycles(track_id, cycle_status, entry_year);
CREATE INDEX scholarship_cycles_deadline_idx ON scholarship_cycles(application_closes_at) WHERE application_closes_at IS NOT NULL;
CREATE INDEX scholarship_cycles_review_idx ON scholarship_cycles(next_review_at, verification_status);

CREATE TABLE scholarship_funding_components (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id uuid NOT NULL REFERENCES scholarship_cycles(id) ON DELETE CASCADE,
  component_type text NOT NULL CHECK (component_type IN ('tuition','stipend','accommodation','insurance','travel','books','application_fee','visa','research','other','unknown')),
  coverage_type text NOT NULL DEFAULT 'unknown' CHECK (coverage_type IN ('full','partial','fixed_amount','percentage','reimbursement','in_kind','other','unknown')),
  amount numeric(14,4) CHECK (amount IS NULL OR amount >= 0),
  currency char(3) CHECK (currency IS NULL OR currency = upper(currency)),
  coverage_percent numeric(5,2) CHECK (coverage_percent IS NULL OR coverage_percent BETWEEN 0 AND 100),
  amount_period text NOT NULL DEFAULT 'unknown' CHECK (amount_period IN ('one_time','month','year','semester','program','other','unknown')),
  coverage_text text NOT NULL DEFAULT '',
  source_id uuid NOT NULL REFERENCES scholarship_sources(id) ON DELETE RESTRICT,
  verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('officially_verified','official_source_not_recent','secondary_source','unverified','unavailable')),
  checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((amount IS NULL) = (currency IS NULL)),
  CHECK (coverage_type <> 'percentage' OR coverage_percent IS NOT NULL)
);
CREATE INDEX scholarship_funding_cycle_idx ON scholarship_funding_components(cycle_id, component_type);
CREATE INDEX scholarship_funding_source_idx ON scholarship_funding_components(source_id);

-- Structured rules allow country allow/deny lists without assuming nationality implies eligibility.
CREATE TABLE catalogue_eligibility_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id uuid REFERENCES academic_programs(id) ON DELETE CASCADE,
  scholarship_track_id uuid REFERENCES scholarship_tracks(id) ON DELETE CASCADE,
  rule_type text NOT NULL CHECK (rule_type IN ('citizenship','residency','degree_level','age','qualification','minimum_grade','subject','language','work_experience','financial_need','nomination','other','unknown')),
  operator text NOT NULL DEFAULT 'unknown' CHECK (operator IN ('equals','one_of','none_of','at_least','at_most','between','contains','required','not_required','unknown')),
  value_state text NOT NULL DEFAULT 'unknown' CHECK (value_state IN ('known','unknown','unannounced','not_applicable')),
  value_json jsonb,
  value_text text,
  source_family text NOT NULL CHECK (source_family IN ('education','scholarship')),
  education_source_id uuid REFERENCES university_sources(id) ON DELETE RESTRICT,
  scholarship_source_id uuid REFERENCES scholarship_sources(id) ON DELETE RESTRICT,
  verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('officially_verified','official_source_not_recent','secondary_source','unverified','unavailable')),
  checked_at timestamptz,
  academic_year text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(program_id, scholarship_track_id) = 1),
  CHECK ((program_id IS NOT NULL AND source_family='education' AND education_source_id IS NOT NULL AND scholarship_source_id IS NULL) OR (scholarship_track_id IS NOT NULL AND source_family='scholarship' AND scholarship_source_id IS NOT NULL AND education_source_id IS NULL)),
  CHECK ((value_state='known') = (value_json IS NOT NULL OR value_text IS NOT NULL))
);
CREATE INDEX catalogue_eligibility_program_idx ON catalogue_eligibility_rules(program_id, rule_type) WHERE program_id IS NOT NULL;
CREATE INDEX catalogue_eligibility_track_idx ON catalogue_eligibility_rules(scholarship_track_id, rule_type) WHERE scholarship_track_id IS NOT NULL;

CREATE TABLE catalogue_eligibility_countries (
  rule_id uuid NOT NULL REFERENCES catalogue_eligibility_rules(id) ON DELETE CASCADE,
  country_code char(2) NOT NULL CHECK (country_code = upper(country_code)),
  treatment text NOT NULL CHECK (treatment IN ('included','excluded')),
  PRIMARY KEY (rule_id, country_code)
);
CREATE INDEX catalogue_eligibility_countries_country_idx ON catalogue_eligibility_countries(country_code, treatment);

-- Explicit qualification guidance; unknown/non-published conversions remain NULL/textual, never inferred.
CREATE TABLE programme_qualification_equivalencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id uuid NOT NULL REFERENCES academic_programs(id) ON DELETE CASCADE,
  country_code char(2) NOT NULL CHECK (country_code = upper(country_code)),
  qualification_name text NOT NULL,
  qualification_board text,
  equivalency_state text NOT NULL DEFAULT 'unknown' CHECK (equivalency_state IN ('accepted','conditional','not_accepted','individual_assessment','unknown')),
  minimum_grade_text text,
  minimum_grade_value numeric(12,4),
  grade_scale text,
  notes text NOT NULL DEFAULT '',
  academic_year text,
  source_id uuid NOT NULL REFERENCES university_sources(id) ON DELETE RESTRICT,
  verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('officially_verified','official_source_not_recent','secondary_source','unverified','unavailable')),
  checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (minimum_grade_value IS NULL OR minimum_grade_value >= 0)
);
CREATE UNIQUE INDEX programme_qualification_equivalencies_key_idx ON programme_qualification_equivalencies(program_id, country_code, lower(qualification_name), coalesce(academic_year, ''));
CREATE INDEX programme_qualification_equivalencies_country_idx ON programme_qualification_equivalencies(country_code, program_id);

-- Reuses existing university and scholarship source records; no parallel source catalogue is introduced.
CREATE TABLE catalogue_application_routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id uuid REFERENCES academic_programs(id) ON DELETE CASCADE,
  scholarship_cycle_id uuid REFERENCES scholarship_cycles(id) ON DELETE CASCADE,
  route_type text NOT NULL CHECK (route_type IN ('direct','central_portal','embassy','nomination','school_nomination','university_nomination','other','unknown')),
  sequence_number integer NOT NULL DEFAULT 1 CHECK (sequence_number > 0),
  label text NOT NULL,
  url text,
  required boolean NOT NULL DEFAULT true,
  source_family text NOT NULL CHECK (source_family IN ('education','scholarship')),
  education_source_id uuid REFERENCES university_sources(id) ON DELETE RESTRICT,
  scholarship_source_id uuid REFERENCES scholarship_sources(id) ON DELETE RESTRICT,
  route_status text NOT NULL DEFAULT 'unknown' CHECK (route_status IN ('active','inactive','unknown')),
  checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(program_id, scholarship_cycle_id) = 1),
  CHECK ((program_id IS NOT NULL AND source_family='education' AND education_source_id IS NOT NULL AND scholarship_source_id IS NULL) OR (scholarship_cycle_id IS NOT NULL AND source_family='scholarship' AND scholarship_source_id IS NOT NULL AND education_source_id IS NULL))
);
CREATE INDEX catalogue_application_routes_program_idx ON catalogue_application_routes(program_id, sequence_number) WHERE program_id IS NOT NULL;
CREATE INDEX catalogue_application_routes_cycle_idx ON catalogue_application_routes(scholarship_cycle_id, sequence_number) WHERE scholarship_cycle_id IS NOT NULL;

CREATE TABLE catalogue_application_deadlines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id uuid NOT NULL REFERENCES catalogue_application_routes(id) ON DELETE CASCADE,
  deadline_stage text NOT NULL CHECK (deadline_stage IN ('applicant','school_nomination','institution','national_nominator','embassy','interview','document','other','unknown')),
  deadline_state text NOT NULL DEFAULT 'unknown' CHECK (deadline_state IN ('published','unannounced','rolling','closed','cancelled','unknown')),
  deadline_at timestamptz,
  deadline_timezone text,
  local_deadline_text text,
  precision text NOT NULL DEFAULT 'unknown' CHECK (precision IN ('date','datetime','rolling','unknown')),
  source_family text NOT NULL CHECK (source_family IN ('education','scholarship')),
  education_source_id uuid REFERENCES university_sources(id) ON DELETE RESTRICT,
  scholarship_source_id uuid REFERENCES scholarship_sources(id) ON DELETE RESTRICT,
  verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('officially_verified','official_source_not_recent','secondary_source','unverified','unavailable')),
  checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((deadline_state='published') = (deadline_at IS NOT NULL)),
  CHECK ((source_family='education' AND education_source_id IS NOT NULL AND scholarship_source_id IS NULL) OR (source_family='scholarship' AND scholarship_source_id IS NOT NULL AND education_source_id IS NULL)),
  CHECK (deadline_state <> 'unannounced' OR deadline_at IS NULL)
);
CREATE INDEX catalogue_application_deadlines_route_idx ON catalogue_application_deadlines(route_id, deadline_stage);
CREATE INDEX catalogue_application_deadlines_due_idx ON catalogue_application_deadlines(deadline_at) WHERE deadline_state='published';

-- Preserve source review history and data-use terms separately from current status columns.
CREATE TABLE catalogue_source_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  education_source_id uuid REFERENCES university_sources(id) ON DELETE CASCADE,
  scholarship_source_id uuid REFERENCES scholarship_sources(id) ON DELETE CASCADE,
  outcome text NOT NULL CHECK (outcome IN ('verified','not_recent','unavailable','rejected','needs_review')),
  checked_at timestamptz NOT NULL DEFAULT now(),
  next_review_at timestamptz,
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  evidence_note text NOT NULL DEFAULT '',
  snapshot_sha256 char(64),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(education_source_id, scholarship_source_id) = 1),
  CHECK (snapshot_sha256 IS NULL OR snapshot_sha256 ~ '^[0-9a-f]{64}$')
);
CREATE INDEX catalogue_source_reviews_education_idx ON catalogue_source_reviews(education_source_id, checked_at DESC) WHERE education_source_id IS NOT NULL;
CREATE INDEX catalogue_source_reviews_scholarship_idx ON catalogue_source_reviews(scholarship_source_id, checked_at DESC) WHERE scholarship_source_id IS NOT NULL;
CREATE INDEX catalogue_source_reviews_next_idx ON catalogue_source_reviews(next_review_at) WHERE next_review_at IS NOT NULL;

CREATE TABLE catalogue_source_metadata (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  education_source_id uuid REFERENCES university_sources(id) ON DELETE CASCADE,
  scholarship_source_id uuid REFERENCES scholarship_sources(id) ON DELETE CASCADE,
  access_method text NOT NULL DEFAULT 'manual' CHECK (access_method IN ('manual','api','download','bulk_export','other','unknown')),
  licence_name text,
  licence_version text,
  licence_url text,
  licence_scope text,
  attribution_required boolean,
  automation_permitted text NOT NULL DEFAULT 'unknown' CHECK (automation_permitted IN ('yes','no','conditional','unknown')),
  update_cadence text,
  reporting_period text,
  checked_at timestamptz,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(education_source_id, scholarship_source_id) = 1),
  UNIQUE (education_source_id),
  UNIQUE (scholarship_source_id)
);
CREATE INDEX catalogue_source_metadata_licence_idx ON catalogue_source_metadata(automation_permitted, access_method);
