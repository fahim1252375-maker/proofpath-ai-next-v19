CREATE TABLE student_catalogue_comparison_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  record_type text NOT NULL CHECK (record_type IN ('university', 'program', 'scholarship')),
  university_id uuid REFERENCES universities(id) ON DELETE CASCADE,
  program_id uuid REFERENCES academic_programs(id) ON DELETE CASCADE,
  scholarship_id uuid REFERENCES scholarships(id) ON DELETE CASCADE,
  student_note text NOT NULL DEFAULT '' CHECK (char_length(student_note) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_catalogue_comparison_target_check CHECK (
    num_nonnulls(university_id, program_id, scholarship_id) = 1
  ),
  CONSTRAINT student_catalogue_comparison_type_target_check CHECK (
    (record_type = 'university' AND university_id IS NOT NULL AND program_id IS NULL AND scholarship_id IS NULL)
    OR (record_type = 'program' AND program_id IS NOT NULL AND university_id IS NULL AND scholarship_id IS NULL)
    OR (record_type = 'scholarship' AND scholarship_id IS NOT NULL AND university_id IS NULL AND program_id IS NULL)
  )
);

CREATE UNIQUE INDEX student_catalogue_comparison_university_unique
  ON student_catalogue_comparison_items(user_id, university_id)
  WHERE university_id IS NOT NULL;
CREATE UNIQUE INDEX student_catalogue_comparison_program_unique
  ON student_catalogue_comparison_items(user_id, program_id)
  WHERE program_id IS NOT NULL;
CREATE UNIQUE INDEX student_catalogue_comparison_scholarship_unique
  ON student_catalogue_comparison_items(user_id, scholarship_id)
  WHERE scholarship_id IS NOT NULL;
CREATE INDEX student_catalogue_comparison_owner_idx
  ON student_catalogue_comparison_items(user_id, record_type, created_at DESC);
