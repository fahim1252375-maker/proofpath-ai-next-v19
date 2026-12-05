ALTER TABLE admission_requirements
  DROP CONSTRAINT IF EXISTS admission_requirements_requirement_type_check;
ALTER TABLE admission_requirements
  ADD CONSTRAINT admission_requirements_requirement_type_check
  CHECK (requirement_type IN ('required','optional','recommended','not_applicable','unknown'));
