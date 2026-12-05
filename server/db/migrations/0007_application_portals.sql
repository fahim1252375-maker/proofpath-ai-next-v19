CREATE TABLE application_portals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  university_id uuid REFERENCES universities(id) ON DELETE CASCADE,
  program_id uuid REFERENCES academic_programs(id) ON DELETE CASCADE,
  source_id uuid NOT NULL REFERENCES university_sources(id) ON DELETE RESTRICT,
  label text NOT NULL DEFAULT 'Official application portal',
  url text NOT NULL,
  entry_year integer,
  status text NOT NULL DEFAULT 'in_review' CHECK (status IN ('in_review', 'published', 'rejected')),
  verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('officially_verified', 'official_source_not_recent', 'secondary_source', 'unverified', 'unavailable')),
  checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(university_id, program_id) = 1)
);
CREATE INDEX application_portals_university_idx ON application_portals(university_id, status, entry_year);
CREATE INDEX application_portals_program_idx ON application_portals(program_id, status, entry_year);
