ALTER TABLE catalogue_record_revisions DROP CONSTRAINT catalogue_record_revisions_state_check;
ALTER TABLE catalogue_record_revisions ADD CONSTRAINT catalogue_record_revisions_state_check CHECK (state IN ('in_review','published','rejected','archived'));
