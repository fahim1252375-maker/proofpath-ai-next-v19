ALTER TABLE document_extractions ADD COLUMN extraction_version integer NOT NULL DEFAULT 1 CHECK (extraction_version>=1);
CREATE TABLE document_extraction_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  extraction_id uuid NOT NULL REFERENCES document_extractions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  revision_number integer NOT NULL CHECK (revision_number>=1),
  fields jsonb NOT NULL,
  fields_sha256 char(64) NOT NULL CHECK (fields_sha256 ~ '^[0-9a-f]{64}$'),
  review_status text NOT NULL CHECK (review_status IN ('needs_confirmation','confirmed','revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(extraction_id,revision_number)
);
CREATE INDEX document_extraction_revisions_owner_idx ON document_extraction_revisions(user_id,extraction_id,revision_number DESC);
