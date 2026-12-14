CREATE TABLE student_university_shortlist (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  university_id uuid NOT NULL REFERENCES universities(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, university_id)
);
CREATE INDEX student_university_shortlist_user_idx
  ON student_university_shortlist(user_id, created_at DESC);

CREATE TABLE student_program_shortlist (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  program_id uuid NOT NULL REFERENCES academic_programs(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, program_id)
);
CREATE INDEX student_program_shortlist_user_idx
  ON student_program_shortlist(user_id, created_at DESC);
