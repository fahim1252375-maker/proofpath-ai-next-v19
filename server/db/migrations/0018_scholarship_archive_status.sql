ALTER TABLE scholarships DROP CONSTRAINT scholarships_status_check;
ALTER TABLE scholarships ADD CONSTRAINT scholarships_status_check CHECK (status IN ('draft','in_review','published','rejected','archived'));
