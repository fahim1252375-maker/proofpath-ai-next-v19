-- Slice 6.10 additive schema preparation.
-- Apply only in an owner-authorized disposable rehearsal first.

ALTER TABLE readiness_assessments ADD COLUMN IF NOT EXISTS request_key text;
CREATE UNIQUE INDEX IF NOT EXISTS readiness_assessments_request_key_unique
  ON readiness_assessments(user_id, COALESCE(application_id::text, '<NULL_APPLICATION>'), request_key)
  WHERE request_key IS NOT NULL;

ALTER TABLE universities ADD COLUMN IF NOT EXISTS lifecycle_state text NOT NULL DEFAULT 'CANDIDATE';
ALTER TABLE academic_programs ADD COLUMN IF NOT EXISTS lifecycle_state text NOT NULL DEFAULT 'CANDIDATE';
ALTER TABLE scholarships ADD COLUMN IF NOT EXISTS lifecycle_state text NOT NULL DEFAULT 'CANDIDATE';

ALTER TABLE universities DROP CONSTRAINT IF EXISTS universities_lifecycle_state_check;
ALTER TABLE academic_programs DROP CONSTRAINT IF EXISTS academic_programs_lifecycle_state_check;
ALTER TABLE scholarships DROP CONSTRAINT IF EXISTS scholarships_lifecycle_state_check;
ALTER TABLE universities ADD CONSTRAINT universities_lifecycle_state_check CHECK (lifecycle_state IN ('CANDIDATE','VERIFIED','IMPORT_READY','APPROVED','PUBLISHED'));
ALTER TABLE academic_programs ADD CONSTRAINT academic_programs_lifecycle_state_check CHECK (lifecycle_state IN ('CANDIDATE','VERIFIED','IMPORT_READY','APPROVED','PUBLISHED'));
ALTER TABLE scholarships ADD CONSTRAINT scholarships_lifecycle_state_check CHECK (lifecycle_state IN ('CANDIDATE','VERIFIED','IMPORT_READY','APPROVED','PUBLISHED'));

CREATE INDEX IF NOT EXISTS universities_lifecycle_state_idx ON universities(lifecycle_state, updated_at DESC);
CREATE INDEX IF NOT EXISTS academic_programs_lifecycle_state_idx ON academic_programs(lifecycle_state, updated_at DESC);
CREATE INDEX IF NOT EXISTS scholarships_lifecycle_state_idx ON scholarships(lifecycle_state, updated_at DESC);
