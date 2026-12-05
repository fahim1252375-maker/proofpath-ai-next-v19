CREATE TABLE catalogue_import_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  import_type text NOT NULL CHECK (import_type IN ('universities','programs','requirements','scholarships','portals','sources')),
  filename text NOT NULL,
  status text NOT NULL DEFAULT 'dry_run' CHECK (status IN ('dry_run','importing','imported','partial','failed')),
  total_rows integer NOT NULL DEFAULT 0 CHECK (total_rows >= 0),
  imported_rows integer NOT NULL DEFAULT 0 CHECK (imported_rows >= 0),
  skipped_rows integer NOT NULL DEFAULT 0 CHECK (skipped_rows >= 0),
  failed_rows integer NOT NULL DEFAULT 0 CHECK (failed_rows >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX catalogue_import_batches_created_idx ON catalogue_import_batches(created_at DESC);
CREATE TABLE catalogue_import_rows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES catalogue_import_batches(id) ON DELETE CASCADE,
  row_number integer NOT NULL CHECK (row_number > 0),
  raw_data jsonb NOT NULL DEFAULT '{}',
  normalized_data jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL CHECK (status IN ('valid','duplicate','invalid','imported','skipped')),
  errors jsonb NOT NULL DEFAULT '[]',
  duplicate_details jsonb NOT NULL DEFAULT '[]',
  record_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(batch_id,row_number)
);
CREATE INDEX catalogue_import_rows_batch_idx ON catalogue_import_rows(batch_id,row_number);
