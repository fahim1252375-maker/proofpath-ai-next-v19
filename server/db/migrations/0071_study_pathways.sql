CREATE TABLE study_pathways (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','paused','completed','archived')),
  target_degree_level text CHECK (target_degree_level IS NULL OR char_length(target_degree_level) <= 100),
  subject text CHECK (subject IS NULL OR char_length(subject) <= 160),
  preferred_countries jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(preferred_countries)='array'),
  preferred_university_id uuid REFERENCES universities(id) ON DELETE SET NULL,
  intended_intake text CHECK (intended_intake IS NULL OR char_length(intended_intake) <= 100),
  target_admission_year integer CHECK (target_admission_year IS NULL OR target_admission_year BETWEEN 2020 AND 2150),
  funding_preference text CHECK (funding_preference IS NULL OR funding_preference IN ('fully_funded','partially_funded','self_funded')),
  max_tuition_budget numeric(14,2) CHECK (max_tuition_budget IS NULL OR max_tuition_budget >= 0),
  budget_currency char(3) CHECK (budget_currency IS NULL OR budget_currency ~ '^[A-Z]{3}$'),
  current_qualifications text NOT NULL DEFAULT '' CHECK (char_length(current_qualifications) <= 2000),
  english_qualification text NOT NULL DEFAULT '' CHECK (char_length(english_qualification) <= 1000),
  career_objectives text NOT NULL DEFAULT '' CHECK (char_length(career_objectives) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id,user_id),
  CHECK ((max_tuition_budget IS NULL) = (budget_currency IS NULL))
);
CREATE INDEX study_pathways_owner_status_idx ON study_pathways(user_id,status,updated_at DESC);

ALTER TABLE pathfinder_milestones
  ADD COLUMN pathway_id uuid,
  ADD COLUMN notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 2000),
  ADD COLUMN ai_generated boolean NOT NULL DEFAULT false,
  ADD COLUMN completed_at timestamptz,
  ADD CONSTRAINT pathfinder_milestones_id_user_unique UNIQUE (id,user_id),
  ADD CONSTRAINT pathfinder_milestones_pathway_owner_fk
    FOREIGN KEY (pathway_id,user_id) REFERENCES study_pathways(id,user_id) ON DELETE CASCADE;

CREATE INDEX pathfinder_milestones_pathway_order_idx
  ON pathfinder_milestones(user_id,pathway_id,sort_order,due_date);
