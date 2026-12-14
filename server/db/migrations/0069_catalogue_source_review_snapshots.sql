-- Keep source evidence bytes private and auditable.
CREATE TABLE catalogue_source_review_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_review_id uuid NOT NULL UNIQUE REFERENCES catalogue_source_reviews(id) ON DELETE RESTRICT,
  file_name text NOT NULL CHECK (length(file_name) BETWEEN 1 AND 240),
  media_type text NOT NULL CHECK (media_type IN ('text/html','application/xhtml+xml','text/plain','application/pdf','application/json')),
  snapshot_bytes bytea NOT NULL CHECK (octet_length(snapshot_bytes) BETWEEN 1 AND 1048576),
  sha256 char(64) NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX catalogue_source_review_snapshots_created_idx ON catalogue_source_review_snapshots(created_at DESC);
ALTER TABLE reviewer_decision_ledger DROP CONSTRAINT IF EXISTS reviewer_decision_ledger_reference_type_check;
ALTER TABLE reviewer_decision_ledger ADD CONSTRAINT reviewer_decision_ledger_reference_type_check CHECK (reference_type IN ('claim','duplicate','record_approval','publication_authorization','final_validation'));
ALTER TABLE reviewer_decision_ledger DROP CONSTRAINT IF EXISTS reviewer_decision_ledger_decision_type_check;
ALTER TABLE reviewer_decision_ledger ADD CONSTRAINT reviewer_decision_ledger_decision_type_check CHECK (decision_type IN ('APPROVE_CLAIM','REJECT_CLAIM','REQUEST_MORE_EVIDENCE','CONFIRM_DUPLICATE','REJECT_DUPLICATE','APPROVE_RECORD','AUTHORIZE_PUBLICATION','FINAL_VALIDATION_PASSED'));
