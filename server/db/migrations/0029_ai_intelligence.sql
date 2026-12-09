-- Execution Slice 4: additive intelligence, source-version and alert controls.
-- No catalogue rows are published by this migration.

ALTER TABLE user_preferences ADD COLUMN scholarship_alerts boolean NOT NULL DEFAULT true;
ALTER TABLE user_preferences ADD COLUMN deadline_alerts boolean NOT NULL DEFAULT true;
ALTER TABLE user_preferences ADD COLUMN cycle_reopening_alerts boolean NOT NULL DEFAULT true;
ALTER TABLE user_preferences ADD COLUMN eligibility_change_alerts boolean NOT NULL DEFAULT true;
ALTER TABLE user_preferences ADD COLUMN source_freshness_alerts boolean NOT NULL DEFAULT true;

CREATE TABLE intelligence_source_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  education_source_id uuid REFERENCES university_sources(id) ON DELETE CASCADE,
  scholarship_source_id uuid REFERENCES scholarship_sources(id) ON DELETE CASCADE,
  snapshot_sha256 char(64) NOT NULL CHECK (snapshot_sha256 ~ '^[0-9a-f]{64}$'),
  captured_at timestamptz NOT NULL DEFAULT now(),
  changed_from_previous boolean NOT NULL DEFAULT false,
  change_summary text NOT NULL DEFAULT '',
  captured_by uuid REFERENCES users(id) ON DELETE SET NULL,
  CHECK (num_nonnulls(education_source_id, scholarship_source_id) = 1)
);
CREATE INDEX intelligence_source_snapshots_education_idx ON intelligence_source_snapshots(education_source_id, captured_at DESC) WHERE education_source_id IS NOT NULL;
CREATE INDEX intelligence_source_snapshots_scholarship_idx ON intelligence_source_snapshots(scholarship_source_id, captured_at DESC) WHERE scholarship_source_id IS NOT NULL;

CREATE TABLE intelligence_match_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_type text NOT NULL CHECK (subject_type IN ('program','scholarship','opportunity')),
  subject_id uuid NOT NULL,
  score integer NOT NULL CHECK (score BETWEEN 0 AND 100),
  eligibility_status text NOT NULL CHECK (eligibility_status IN ('eligible','conditionally_eligible','unknown','not_eligible')),
  breakdown jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX intelligence_match_runs_user_idx ON intelligence_match_runs(user_id, created_at DESC);
CREATE INDEX intelligence_match_runs_subject_idx ON intelligence_match_runs(subject_type, subject_id, created_at DESC);
