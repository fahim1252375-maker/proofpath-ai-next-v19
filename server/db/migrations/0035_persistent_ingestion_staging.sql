-- V12: persistent, review-first ingestion staging. No catalogue record is
-- published by this migration; all ingested records begin in review_required.
CREATE TABLE IF NOT EXISTS ingestion_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text NOT NULL UNIQUE CHECK (length(idempotency_key) BETWEEN 8 AND 128),
  initiated_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'review_required' CHECK (status IN ('staged','review_required','verified','import_ready','approved','published','failed')),
  source_count integer NOT NULL DEFAULT 0 CHECK (source_count >= 0),
  record_count integer NOT NULL DEFAULT 0 CHECK (record_count >= 0),
  database_written boolean NOT NULL DEFAULT true,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ingestion_batches_initiated_idx ON ingestion_batches(initiated_by, created_at DESC);

CREATE TABLE IF NOT EXISTS ingestion_source_artifacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES ingestion_batches(id) ON DELETE CASCADE,
  source_path text NOT NULL CHECK (length(source_path) BETWEEN 1 AND 500),
  source_format text NOT NULL CHECK (source_format IN ('csv','json','html','xlsx','pdf')),
  sha256 char(64) NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  bytes bigint NOT NULL CHECK (bytes >= 0 AND bytes <= 52428800),
  status text NOT NULL CHECK (status IN ('parsed','failed')),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(batch_id, source_path)
);
CREATE INDEX IF NOT EXISTS ingestion_source_artifacts_batch_idx ON ingestion_source_artifacts(batch_id, created_at);

CREATE TABLE IF NOT EXISTS ingestion_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES ingestion_batches(id) ON DELETE CASCADE,
  stable_key text NOT NULL CHECK (length(stable_key) BETWEEN 1 AND 240),
  raw_record jsonb NOT NULL,
  normalized_record jsonb NOT NULL,
  review_state text NOT NULL DEFAULT 'review_required' CHECK (review_state IN ('pending_verification','review_required','verified','import_ready','approved','published','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(batch_id, stable_key)
);
CREATE INDEX IF NOT EXISTS ingestion_records_review_idx ON ingestion_records(review_state, created_at DESC);
CREATE INDEX IF NOT EXISTS ingestion_records_batch_idx ON ingestion_records(batch_id, created_at);

CREATE TABLE IF NOT EXISTS ingestion_lineage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  record_id uuid NOT NULL REFERENCES ingestion_records(id) ON DELETE CASCADE,
  source_artifact_id uuid NOT NULL REFERENCES ingestion_source_artifacts(id) ON DELETE RESTRICT,
  field_name text NOT NULL CHECK (length(field_name) BETWEEN 1 AND 180),
  raw_value text,
  normalized_value text,
  review_state text NOT NULL DEFAULT 'pending_verification' CHECK (review_state IN ('pending_verification','human_review_required','verified')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(record_id, source_artifact_id, field_name)
);
CREATE INDEX IF NOT EXISTS ingestion_lineage_record_idx ON ingestion_lineage(record_id, field_name);

CREATE TABLE IF NOT EXISTS ingestion_quality_findings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES ingestion_batches(id) ON DELETE CASCADE,
  record_id uuid REFERENCES ingestion_records(id) ON DELETE CASCADE,
  severity text NOT NULL CHECK (severity IN ('error','warning','review_required')),
  code text NOT NULL CHECK (length(code) BETWEEN 1 AND 120),
  field_name text,
  message text NOT NULL CHECK (length(message) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ingestion_quality_findings_batch_idx ON ingestion_quality_findings(batch_id, severity, created_at DESC);
