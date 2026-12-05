ALTER TABLE catalogue_import_batches DROP CONSTRAINT catalogue_import_batches_import_type_check;
ALTER TABLE catalogue_import_batches ADD CONSTRAINT catalogue_import_batches_import_type_check CHECK (import_type IN ('universities','programs','requirements','scholarships','portals','sources','global_bundle'));

CREATE TABLE catalogue_external_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_system text NOT NULL CHECK (length(btrim(source_system)) > 0),
  external_key text NOT NULL CHECK (length(btrim(external_key)) > 0),
  university_id uuid REFERENCES universities(id) ON DELETE CASCADE,
  program_id uuid REFERENCES academic_programs(id) ON DELETE CASCADE,
  scholarship_id uuid REFERENCES scholarships(id) ON DELETE CASCADE,
  scholarship_track_id uuid REFERENCES scholarship_tracks(id) ON DELETE CASCADE,
  scholarship_cycle_id uuid REFERENCES scholarship_cycles(id) ON DELETE CASCADE,
  application_route_id uuid REFERENCES catalogue_application_routes(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(university_id,program_id,scholarship_id,scholarship_track_id,scholarship_cycle_id,application_route_id)=1),
  UNIQUE (source_system,external_key)
);
CREATE INDEX catalogue_external_keys_university_idx ON catalogue_external_keys(university_id) WHERE university_id IS NOT NULL;
CREATE INDEX catalogue_external_keys_program_idx ON catalogue_external_keys(program_id) WHERE program_id IS NOT NULL;
CREATE INDEX catalogue_external_keys_scholarship_idx ON catalogue_external_keys(scholarship_id) WHERE scholarship_id IS NOT NULL;
CREATE INDEX catalogue_external_keys_track_idx ON catalogue_external_keys(scholarship_track_id) WHERE scholarship_track_id IS NOT NULL;
CREATE INDEX catalogue_external_keys_cycle_idx ON catalogue_external_keys(scholarship_cycle_id) WHERE scholarship_cycle_id IS NOT NULL;
CREATE INDEX catalogue_external_keys_route_idx ON catalogue_external_keys(application_route_id) WHERE application_route_id IS NOT NULL;

CREATE TABLE catalogue_import_bundles (
  batch_id uuid PRIMARY KEY REFERENCES catalogue_import_batches(id) ON DELETE CASCADE,
  source_system text NOT NULL,
  manifest_sha256 char(64) NOT NULL CHECK (manifest_sha256 ~ '^[0-9a-f]{64}$'),
  manifest jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz
);

CREATE TABLE catalogue_import_bundle_files (
  batch_id uuid NOT NULL REFERENCES catalogue_import_batches(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  file_type text NOT NULL CHECK (file_type IN ('institutions','programmes','scholarships','tracks','cycles','destinations','funding','eligibility','equivalencies','routes','deadlines')),
  file_order integer NOT NULL CHECK (file_order > 0),
  sha256 char(64) NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  row_count integer NOT NULL CHECK (row_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (batch_id,file_name),
  UNIQUE (batch_id,file_order)
);
CREATE INDEX catalogue_import_bundle_files_type_idx ON catalogue_import_bundle_files(batch_id,file_type,file_order);

-- Track and selected destination claims need their own source evidence.
ALTER TABLE scholarship_tracks ADD COLUMN source_id uuid REFERENCES scholarship_sources(id) ON DELETE RESTRICT;
ALTER TABLE scholarship_tracks ADD COLUMN source_checked_at timestamptz;
ALTER TABLE scholarship_track_destinations ADD COLUMN source_id uuid REFERENCES scholarship_sources(id) ON DELETE RESTRICT;
ALTER TABLE scholarship_track_destinations ADD COLUMN verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('officially_verified','official_source_not_recent','secondary_source','unverified','unavailable'));
ALTER TABLE scholarship_track_destinations ADD COLUMN checked_at timestamptz;

CREATE FUNCTION validate_track_source_parent()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE award_id uuid;
BEGIN
  SELECT scholarship_id INTO award_id FROM scholarship_tracks WHERE id=NEW.track_id;
  IF award_id IS NULL OR NEW.source_id IS NULL OR NOT catalogue_scholarship_source_matches_award(NEW.source_id,award_id) THEN
    RAISE EXCEPTION 'source % does not support destination % on track %', NEW.source_id, NEW.country_code, NEW.track_id USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER scholarship_track_destinations_source_parent BEFORE INSERT OR UPDATE OF track_id,source_id ON scholarship_track_destinations FOR EACH ROW EXECUTE FUNCTION validate_track_source_parent();

CREATE FUNCTION validate_scholarship_track_source_parent()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.source_id IS NOT NULL AND NOT catalogue_scholarship_source_matches_award(NEW.source_id,NEW.scholarship_id) THEN
    RAISE EXCEPTION 'source % does not support scholarship track %', NEW.source_id, NEW.id USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER scholarship_tracks_source_parent BEFORE INSERT OR UPDATE OF scholarship_id,source_id ON scholarship_tracks FOR EACH ROW EXECUTE FUNCTION validate_scholarship_track_source_parent();

-- Preserve source dates without manufacturing a timestamp or timezone.
ALTER TABLE scholarship_cycles ADD COLUMN application_opens_date date;
ALTER TABLE scholarship_cycles ADD COLUMN application_closes_date date;
ALTER TABLE scholarship_cycles ADD COLUMN deadline_precision text NOT NULL DEFAULT 'unknown' CHECK (deadline_precision IN ('date','datetime','unknown'));
ALTER TABLE scholarship_cycles DROP CONSTRAINT scholarship_cycles_check1;
ALTER TABLE scholarship_cycles ADD CONSTRAINT scholarship_cycles_check1 CHECK (
  (deadline_state='published' AND ((deadline_precision='datetime' AND application_closes_at IS NOT NULL AND application_closes_date IS NULL) OR (deadline_precision='date' AND application_closes_date IS NOT NULL AND application_closes_at IS NULL)))
  OR (deadline_state<>'published' AND application_closes_at IS NULL AND application_closes_date IS NULL)
);
ALTER TABLE scholarship_cycles DROP CONSTRAINT scholarship_cycles_check2;
ALTER TABLE scholarship_cycles ADD CONSTRAINT scholarship_cycles_check2 CHECK (deadline_state<>'unannounced' OR (application_closes_at IS NULL AND application_closes_date IS NULL));

ALTER TABLE catalogue_application_deadlines ADD COLUMN deadline_date date;
ALTER TABLE catalogue_application_deadlines DROP CONSTRAINT catalogue_application_deadlines_check;
ALTER TABLE catalogue_application_deadlines ADD CONSTRAINT catalogue_application_deadline_precision_check CHECK (
  (deadline_state IN ('published','closed') AND ((precision='datetime' AND deadline_at IS NOT NULL AND deadline_date IS NULL) OR (precision='date' AND deadline_date IS NOT NULL AND deadline_at IS NULL)))
  OR (deadline_state NOT IN ('published','closed') AND deadline_at IS NULL AND deadline_date IS NULL)
);
ALTER TABLE catalogue_application_deadlines DROP CONSTRAINT catalogue_application_deadlines_check2;
ALTER TABLE catalogue_application_deadlines ADD CONSTRAINT catalogue_application_deadlines_unannounced_check CHECK (deadline_state<>'unannounced' OR (deadline_at IS NULL AND deadline_date IS NULL));

ALTER TABLE academic_programs ADD COLUMN teaching_language text;
ALTER TABLE academic_programs ADD COLUMN study_mode text;
ALTER TABLE academic_programs ADD COLUMN campus text;
