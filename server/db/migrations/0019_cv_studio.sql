CREATE TABLE student_cvs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  template text NOT NULL DEFAULT 'modern' CHECK (template IN ('academic','modern','technical','scholarship')),
  document jsonb NOT NULL DEFAULT '{}'::jsonb,
  archived_at timestamptz,
  last_export_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX student_cvs_user_updated_idx ON student_cvs(user_id, archived_at, updated_at DESC);

CREATE TABLE student_cv_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cv_id uuid NOT NULL REFERENCES student_cvs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  version_name text NOT NULL DEFAULT 'Autosave' CHECK (length(version_name) BETWEEN 1 AND 100),
  title text NOT NULL,
  template text NOT NULL CHECK (template IN ('academic','modern','technical','scholarship')),
  document jsonb NOT NULL,
  content_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX student_cv_versions_owner_idx ON student_cv_versions(user_id,cv_id,created_at DESC);
CREATE UNIQUE INDEX student_cv_versions_dedup_idx ON student_cv_versions(cv_id,content_hash);
