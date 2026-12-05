CREATE TABLE catalogue_record_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  record_type text NOT NULL CHECK (record_type IN ('universities','programs','scholarships')),
  record_id uuid NOT NULL,
  requested_by uuid REFERENCES users(id) ON DELETE SET NULL,
  previous_state jsonb NOT NULL,
  state text NOT NULL DEFAULT 'in_review' CHECK (state IN ('in_review','published','rejected')),
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  review_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);
CREATE INDEX catalogue_record_revisions_record_idx ON catalogue_record_revisions(record_type,record_id,created_at DESC);

CREATE TABLE catalogue_record_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  revision_id uuid NOT NULL REFERENCES catalogue_record_revisions(id) ON DELETE CASCADE,
  field_name text NOT NULL,
  previous_value jsonb,
  new_value jsonb,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  verification_status text NOT NULL DEFAULT 'unverified',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX catalogue_record_changes_revision_idx ON catalogue_record_changes(revision_id,created_at DESC);
