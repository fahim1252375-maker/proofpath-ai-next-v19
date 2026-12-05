CREATE TABLE study_budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  target_country char(2),
  entry_year integer,
  currency char(3) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX study_budgets_user_idx ON study_budgets(user_id, created_at DESC);

CREATE TABLE study_budget_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_id uuid NOT NULL REFERENCES study_budgets(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('tuition', 'living', 'housing', 'insurance', 'travel', 'application', 'other', 'scholarship', 'grant')),
  label text NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  currency char(3) NOT NULL,
  period text NOT NULL CHECK (period IN ('monthly', 'annual', 'one_time')),
  is_estimate boolean NOT NULL DEFAULT true,
  source_url text,
  source_notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX study_budget_items_budget_idx ON study_budget_items(budget_id, category, created_at);
