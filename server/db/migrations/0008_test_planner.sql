CREATE TABLE test_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  test_name text NOT NULL CHECK (test_name IN ('IELTS', 'TOEFL', 'PTE', 'DET', 'SAT', 'ACT', 'Other')),
  planned_date date,
  target_score text,
  actual_score text,
  status text NOT NULL DEFAULT 'planning' CHECK (status IN ('planning', 'preparing', 'completed', 'cancelled')),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX test_plans_user_date_idx ON test_plans(user_id, planned_date);

CREATE TABLE test_study_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_plan_id uuid NOT NULL REFERENCES test_plans(id) ON DELETE CASCADE,
  title text NOT NULL,
  scheduled_date date,
  duration_minutes integer CHECK (duration_minutes IS NULL OR duration_minutes BETWEEN 1 AND 600),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX test_study_sessions_plan_idx ON test_study_sessions(test_plan_id, scheduled_date);
