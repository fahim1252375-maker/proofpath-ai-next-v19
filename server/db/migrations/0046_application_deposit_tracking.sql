-- Student-owned offer deposit tracking; payment entries remain self-reported.
ALTER TABLE applications
  ADD COLUMN deposit_status text NOT NULL DEFAULT 'not_recorded',
  ADD COLUMN deposit_due_date date,
  ADD COLUMN deposit_paid_at date,
  ADD COLUMN deposit_notes text NOT NULL DEFAULT '',
  ADD COLUMN deposit_evidence_title text,
  ADD COLUMN deposit_evidence_url text;

ALTER TABLE applications
  ADD CONSTRAINT applications_deposit_status_check
    CHECK (deposit_status IN ('not_recorded','not_required','pending','student_reported_paid','waived')),
  ADD CONSTRAINT applications_deposit_paid_date_check
    CHECK (deposit_paid_at IS NULL OR deposit_status='student_reported_paid'),
  ADD CONSTRAINT applications_deposit_evidence_pair_check
    CHECK ((deposit_evidence_title IS NULL) = (deposit_evidence_url IS NULL)),
  ADD CONSTRAINT applications_deposit_evidence_url_check
    CHECK (deposit_evidence_url IS NULL OR (deposit_evidence_url ~ '^https://[^/]+/' AND deposit_evidence_url !~ '^https://[^/]*@')),
  ADD CONSTRAINT applications_deposit_notes_length_check
    CHECK (char_length(deposit_notes) <= 1200);

CREATE INDEX applications_deposit_due_idx
  ON applications(user_id,deposit_due_date)
  WHERE deposit_status='pending' AND deposit_due_date IS NOT NULL;
