CREATE TABLE research_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  url text NOT NULL,
  organization text,
  source_type text NOT NULL DEFAULT 'other' CHECK (source_type IN ('official', 'secondary', 'other')),
  status text NOT NULL DEFAULT 'to_read' CHECK (status IN ('to_read', 'reviewing', 'reviewed', 'archived')),
  notes text NOT NULL DEFAULT '',
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  added_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX research_items_user_status_idx ON research_items(user_id, status, added_at DESC);

CREATE TABLE saved_searches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  query_text text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT '',
  country_code char(2),
  degree_level text NOT NULL DEFAULT '',
  subject text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, name)
);
CREATE INDEX saved_searches_user_idx ON saved_searches(user_id, created_at DESC);
