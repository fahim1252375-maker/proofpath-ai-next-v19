ALTER TABLE student_profiles ADD COLUMN nationality_code char(2);
ALTER TABLE user_preferences ADD COLUMN reminder_days integer[] NOT NULL DEFAULT ARRAY[30,14,7,3,1]::integer[];
ALTER TABLE notifications ADD COLUMN notification_key text;
CREATE UNIQUE INDEX notifications_user_notification_key_unique ON notifications(user_id, notification_key) WHERE notification_key IS NOT NULL;

CREATE TABLE student_scholarship_shortlist (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scholarship_id uuid NOT NULL REFERENCES scholarships(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id, scholarship_id)
);
CREATE INDEX student_scholarship_shortlist_user_idx ON student_scholarship_shortlist(user_id, created_at);

CREATE TABLE comparison_sets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX comparison_sets_user_idx ON comparison_sets(user_id, updated_at DESC);
CREATE UNIQUE INDEX comparison_sets_default_unique ON comparison_sets(user_id) WHERE name='My comparison';
CREATE TABLE comparison_set_items (
  comparison_set_id uuid NOT NULL REFERENCES comparison_sets(id) ON DELETE CASCADE,
  opportunity_id uuid NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(comparison_set_id, opportunity_id)
);
CREATE INDEX comparison_set_items_opportunity_idx ON comparison_set_items(opportunity_id);
WITH legacy AS (
  SELECT DISTINCT user_id FROM comparison_items
), sets AS (
  INSERT INTO comparison_sets(user_id, name)
  SELECT user_id, 'My comparison' FROM legacy
  RETURNING id, user_id
)
INSERT INTO comparison_set_items(comparison_set_id, opportunity_id, created_at)
SELECT s.id, ci.opportunity_id, ci.created_at
FROM sets s JOIN comparison_items ci ON ci.user_id=s.user_id
ON CONFLICT DO NOTHING;

CREATE TABLE study_budget_scenarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_id uuid NOT NULL REFERENCES study_budgets(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  scenario_type text NOT NULL CHECK (scenario_type IN ('baseline','scholarship','custom')),
  tuition_coverage_percent numeric(5,2) NOT NULL DEFAULT 0 CHECK (tuition_coverage_percent BETWEEN 0 AND 100),
  annual_living_stipend numeric(12,2) CHECK (annual_living_stipend IS NULL OR annual_living_stipend >= 0),
  currency char(3) NOT NULL,
  hypothetical boolean NOT NULL DEFAULT true,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX study_budget_scenarios_budget_idx ON study_budget_scenarios(budget_id, created_at);

CREATE TABLE pathfinder_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  milestone_key text,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  module_path text NOT NULL DEFAULT '/app/pathfinder',
  sort_order integer NOT NULL DEFAULT 100,
  source_url text,
  due_date date,
  status text NOT NULL DEFAULT 'not_started' CHECK(status IN ('not_started','in_progress','completed','blocked')),
  is_custom boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, milestone_key)
);
CREATE INDEX pathfinder_milestones_owner_status_idx ON pathfinder_milestones(user_id, status, due_date);

CREATE TABLE exchange_rate_cache (
  base_currency char(3) NOT NULL,
  quote_currency char(3) NOT NULL,
  rate numeric(20,10) NOT NULL CHECK(rate > 0),
  rate_date date NOT NULL,
  provider text NOT NULL,
  provider_sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(base_currency, quote_currency)
);
CREATE INDEX exchange_rate_cache_fetched_idx ON exchange_rate_cache(fetched_at);

ALTER TABLE university_sources ADD COLUMN source_use_classification text NOT NULL DEFAULT 'manual_only' CHECK(source_use_classification IN ('permitted','manual_only','prohibited'));
ALTER TABLE university_sources ADD COLUMN license_name text;
ALTER TABLE university_sources ADD COLUMN permission_notes text;
ALTER TABLE university_sources ADD COLUMN attribution_text text;
ALTER TABLE university_sources ADD COLUMN reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE scholarship_sources ADD COLUMN source_use_classification text NOT NULL DEFAULT 'manual_only' CHECK(source_use_classification IN ('permitted','manual_only','prohibited'));
ALTER TABLE scholarship_sources ADD COLUMN license_name text;
ALTER TABLE scholarship_sources ADD COLUMN permission_notes text;
ALTER TABLE scholarship_sources ADD COLUMN attribution_text text;
ALTER TABLE scholarship_sources ADD COLUMN reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL;

CREATE TABLE catalogue_publication_audit (
  id bigserial PRIMARY KEY,
  record_type text NOT NULL,
  record_id uuid NOT NULL,
  verification_status text NOT NULL,
  finding text NOT NULL,
  audited_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO catalogue_publication_audit(record_type,record_id,verification_status,finding)
SELECT 'university',id,verification_status,'Existing published record audited during Phase D-Extension; not automatically unpublished.' FROM universities WHERE status='published' AND verification_status <> 'officially_verified'
UNION ALL
SELECT 'program',id,verification_status,'Existing published record audited during Phase D-Extension; not automatically unpublished.' FROM academic_programs WHERE status='published' AND verification_status <> 'officially_verified'
UNION ALL
SELECT 'scholarship',id,verification_status,'Existing published record audited during Phase D-Extension; not automatically unpublished.' FROM scholarships WHERE status='published' AND verification_status <> 'officially_verified';

CREATE FUNCTION enforce_catalogue_publication_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE evidence_count integer;
BEGIN
  IF NEW.status <> 'published' THEN RETURN NEW; END IF;
  IF NEW.verification_status <> 'officially_verified' THEN
    RAISE EXCEPTION 'Published catalogue records require officially_verified status' USING ERRCODE='23514';
  END IF;
  IF TG_TABLE_NAME='universities' THEN
    SELECT count(DISTINCT e.field_name) INTO evidence_count
    FROM education_field_evidence e JOIN university_sources s ON s.id=e.source_id
    WHERE e.university_id=NEW.id AND e.verification_status='officially_verified'
      AND e.checked_at IS NOT NULL AND s.source_type='official' AND s.freshness_status='officially_verified'
      AND s.checked_at IS NOT NULL AND s.source_use_classification <> 'prohibited'
      AND e.field_name IN ('official_name','country_code','recognition_status');
    IF evidence_count < 3 THEN RAISE EXCEPTION 'University publication requires current official identity, country and recognition evidence' USING ERRCODE='23514'; END IF;
  ELSIF TG_TABLE_NAME='academic_programs' THEN
    SELECT count(DISTINCT e.field_name) INTO evidence_count
    FROM education_field_evidence e JOIN university_sources s ON s.id=e.source_id
    WHERE e.program_id=NEW.id AND e.verification_status='officially_verified'
      AND e.checked_at IS NOT NULL AND s.source_type='official' AND s.freshness_status='officially_verified'
      AND s.checked_at IS NOT NULL AND s.source_use_classification <> 'prohibited'
      AND e.field_name IN ('official_title','degree_level','requirements','application_url');
    IF evidence_count < 4 OR NOT EXISTS (SELECT 1 FROM universities u WHERE u.id=NEW.university_id AND u.status='published' AND u.verification_status='officially_verified') THEN
      RAISE EXCEPTION 'Program publication requires a verified parent and current official title, level, requirements and application evidence' USING ERRCODE='23514';
    END IF;
  ELSE
    SELECT count(DISTINCT e.field_name) INTO evidence_count
    FROM scholarship_field_evidence e JOIN scholarship_sources s ON s.id=e.source_id
    WHERE e.scholarship_id=NEW.id AND e.verification_status='officially_verified'
      AND e.checked_at IS NOT NULL AND s.source_type='official' AND s.freshness_status='officially_verified'
      AND s.checked_at IS NOT NULL AND s.source_use_classification <> 'prohibited'
      AND e.field_name IN ('title','country_code','degree_level','funding','application_url','deadline');
    IF evidence_count < 6 THEN RAISE EXCEPTION 'Scholarship publication requires current official award, country, level, funding, URL and deadline evidence' USING ERRCODE='23514'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER universities_publication_evidence BEFORE INSERT OR UPDATE OF status,verification_status ON universities FOR EACH ROW EXECUTE FUNCTION enforce_catalogue_publication_evidence();
CREATE TRIGGER programs_publication_evidence BEFORE INSERT OR UPDATE OF status,verification_status ON academic_programs FOR EACH ROW EXECUTE FUNCTION enforce_catalogue_publication_evidence();
CREATE TRIGGER scholarships_publication_evidence BEFORE INSERT OR UPDATE OF status,verification_status ON scholarships FOR EACH ROW EXECUTE FUNCTION enforce_catalogue_publication_evidence();
