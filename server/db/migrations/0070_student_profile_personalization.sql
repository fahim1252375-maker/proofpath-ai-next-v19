ALTER TABLE student_profiles
  ADD COLUMN research_interests text NOT NULL DEFAULT '',
  ADD COLUMN career_objectives text NOT NULL DEFAULT '';

ALTER TABLE student_profiles
  ADD CONSTRAINT student_profiles_research_interests_length
    CHECK (char_length(research_interests) <= 2000),
  ADD CONSTRAINT student_profiles_career_objectives_length
    CHECK (char_length(career_objectives) <= 2000);
