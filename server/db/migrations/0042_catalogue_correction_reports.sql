CREATE TABLE catalogue_correction_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  record_type text NOT NULL CHECK (record_type IN ('university', 'program', 'scholarship')),
  record_id uuid NOT NULL,
  issue_type text NOT NULL CHECK (issue_type IN ('incorrect_information', 'broken_official_source', 'outdated_information', 'conflicting_information')),
  field_name text CHECK (field_name IS NULL OR char_length(field_name) BETWEEN 1 AND 120),
  source_id uuid,
  explanation text NOT NULL CHECK (char_length(explanation) BETWEEN 20 AND 2000),
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'under_review', 'resolved', 'not_actionable')),
  submitted_by uuid REFERENCES users(id) ON DELETE SET NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (issue_type = 'broken_official_source' OR field_name IS NOT NULL)
);
CREATE INDEX catalogue_correction_reports_record_status_idx
  ON catalogue_correction_reports(record_type, record_id, status, submitted_at DESC);
CREATE INDEX catalogue_correction_reports_owner_idx
  ON catalogue_correction_reports(submitted_by, submitted_at DESC);

CREATE TABLE catalogue_correction_report_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES catalogue_correction_reports(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN ('report_submitted', 'status_changed')),
  from_status text CHECK (from_status IS NULL OR from_status IN ('submitted', 'under_review', 'resolved', 'not_actionable')),
  to_status text NOT NULL CHECK (to_status IN ('submitted', 'under_review', 'resolved', 'not_actionable')),
  reviewer_note text NOT NULL DEFAULT '' CHECK (char_length(reviewer_note) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((event_type = 'report_submitted' AND from_status IS NULL AND to_status = 'submitted') OR (event_type = 'status_changed' AND from_status IS NOT NULL AND from_status <> to_status))
);
CREATE INDEX catalogue_correction_report_events_history_idx
  ON catalogue_correction_report_events(report_id, created_at, id);

CREATE FUNCTION prevent_catalogue_correction_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.actor_id IS NOT NULL AND NEW.actor_id IS NULL
    AND (to_jsonb(NEW) - 'actor_id') = (to_jsonb(OLD) - 'actor_id') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Catalogue correction history is append-only' USING ERRCODE='55000';
END $$;
CREATE TRIGGER catalogue_correction_events_append_only
  BEFORE UPDATE OR DELETE ON catalogue_correction_report_events
  FOR EACH ROW EXECUTE FUNCTION prevent_catalogue_correction_event_mutation();

CREATE FUNCTION preserve_catalogue_correction_report_submission() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.submitted_by IS NOT NULL AND NEW.submitted_by IS NULL THEN
    IF (to_jsonb(NEW) - 'submitted_by') = (to_jsonb(OLD) - 'submitted_by') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Catalogue correction account anonymization may only clear submitter identity' USING ERRCODE='55000';
  END IF;
  IF NEW.record_type IS DISTINCT FROM OLD.record_type
    OR NEW.record_id IS DISTINCT FROM OLD.record_id
    OR NEW.issue_type IS DISTINCT FROM OLD.issue_type
    OR NEW.field_name IS DISTINCT FROM OLD.field_name
    OR NEW.source_id IS DISTINCT FROM OLD.source_id
    OR NEW.explanation IS DISTINCT FROM OLD.explanation
    OR NEW.submitted_by IS DISTINCT FROM OLD.submitted_by
    OR NEW.submitted_at IS DISTINCT FROM OLD.submitted_at THEN
    RAISE EXCEPTION 'Catalogue correction submissions are immutable' USING ERRCODE='55000';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER catalogue_correction_submission_immutable
  BEFORE UPDATE ON catalogue_correction_reports
  FOR EACH ROW EXECUTE FUNCTION preserve_catalogue_correction_report_submission();

CREATE FUNCTION prevent_catalogue_correction_report_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Catalogue correction reports are retained for review history' USING ERRCODE='55000';
END $$;
CREATE TRIGGER catalogue_correction_reports_no_delete
  BEFORE DELETE ON catalogue_correction_reports
  FOR EACH ROW EXECUTE FUNCTION prevent_catalogue_correction_report_delete();
