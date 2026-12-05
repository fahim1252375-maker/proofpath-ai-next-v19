ALTER TABLE pathfinder_preferences
  ALTER COLUMN preferred_countries DROP DEFAULT,
  ALTER COLUMN preferred_countries TYPE jsonb USING to_jsonb(preferred_countries),
  ALTER COLUMN preferred_countries SET DEFAULT '[]'::jsonb;
