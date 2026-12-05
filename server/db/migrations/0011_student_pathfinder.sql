CREATE TABLE pathfinder_preferences (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  degree_level text,
  subject text,
  preferred_countries text[] NOT NULL DEFAULT '{}',
  entry_year integer CHECK (entry_year IS NULL OR entry_year BETWEEN 2000 AND 2100),
  annual_budget numeric(12,2) CHECK (annual_budget IS NULL OR annual_budget >= 0),
  budget_currency char(3),
  funding_needed boolean NOT NULL DEFAULT false,
  english_test text CHECK (english_test IS NULL OR english_test IN ('IELTS','TOEFL','PTE','DET','Other')),
  english_score text,
  study_mode text NOT NULL DEFAULT 'any' CHECK (study_mode IN ('any','on-campus','online')),
  current_step text NOT NULL DEFAULT 'academic' CHECK (current_step IN ('academic','preferences','readiness','matches')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((annual_budget IS NULL) = (budget_currency IS NULL))
);
CREATE TABLE pathfinder_recommendations (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  program_id uuid NOT NULL REFERENCES academic_programs(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, program_id)
);
CREATE INDEX pathfinder_recommendations_user_idx ON pathfinder_recommendations(user_id, created_at DESC);
