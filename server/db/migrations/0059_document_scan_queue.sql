CREATE TABLE document_scan_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES student_documents(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  document_sha256 char(64) NOT NULL CHECK (document_sha256 ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','clean','infected','error','not_configured')),
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count BETWEEN 0 AND 8),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  lease_started_at timestamptz,
  scanner text,
  scanner_signature text,
  error_code text,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(document_id,document_sha256),
  CHECK ((status='running')=(lease_started_at IS NOT NULL)),
  CHECK (status NOT IN ('clean','infected') OR (completed_at IS NOT NULL AND scanner IS NOT NULL AND error_code IS NULL)),
  CHECK (status<>'error' OR error_code IS NOT NULL),
  CHECK (status NOT IN ('pending','running') OR completed_at IS NULL)
);
CREATE INDEX document_scan_jobs_queue_idx ON document_scan_jobs(next_attempt_at,created_at) WHERE status IN ('pending','error');
CREATE INDEX document_scan_jobs_lease_idx ON document_scan_jobs(lease_started_at) WHERE status='running';
CREATE INDEX document_scan_jobs_owner_idx ON document_scan_jobs(user_id,created_at DESC);

CREATE TABLE document_scan_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  job_id uuid NOT NULL REFERENCES document_scan_jobs(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN ('queued','started','clean','infected','retry','error','not_configured','quarantined')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX document_scan_events_history_idx ON document_scan_events(job_id,id);
