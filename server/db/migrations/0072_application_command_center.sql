-- Application Command Center: relate plans to saved catalogue records and pathways.
ALTER TABLE applications
  ALTER COLUMN opportunity_id DROP NOT NULL,
  ADD COLUMN university_id uuid REFERENCES universities(id) ON DELETE RESTRICT,
  ADD COLUMN academic_program_id uuid,
  ADD COLUMN scholarship_id uuid REFERENCES scholarships(id) ON DELETE SET NULL,
  ADD COLUMN pathway_id uuid REFERENCES study_pathways(id) ON DELETE SET NULL,
  ADD COLUMN archived_at timestamptz,
  ADD CONSTRAINT applications_catalogue_target_check
    CHECK (opportunity_id IS NOT NULL OR university_id IS NOT NULL OR pathway_id IS NOT NULL),
  ADD CONSTRAINT applications_program_requires_university_check
    CHECK (academic_program_id IS NULL OR university_id IS NOT NULL);

ALTER TABLE academic_programs
  ADD CONSTRAINT academic_programs_id_university_unique UNIQUE (id,university_id);

ALTER TABLE applications
  ADD CONSTRAINT applications_program_university_fk
    FOREIGN KEY (academic_program_id,university_id)
    REFERENCES academic_programs(id,university_id) ON DELETE SET NULL (academic_program_id) NOT VALID,
  ADD CONSTRAINT applications_id_user_unique UNIQUE (id,user_id);

ALTER TABLE application_tasks
  ADD COLUMN priority text NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low','normal','high')),
  ADD COLUMN description text NOT NULL DEFAULT ''
    CHECK (char_length(description) <= 1000),
  ADD CONSTRAINT application_tasks_id_user_unique UNIQUE (id,user_id),
  ADD CONSTRAINT application_tasks_application_owner_fk
    FOREIGN KEY (application_id,user_id)
    REFERENCES applications(id,user_id) ON DELETE CASCADE NOT VALID;

ALTER TABLE application_documents
  ADD CONSTRAINT application_documents_application_owner_fk
    FOREIGN KEY (application_id,user_id)
    REFERENCES applications(id,user_id) ON DELETE CASCADE NOT VALID,
  ADD CONSTRAINT application_documents_document_owner_fk
    FOREIGN KEY (document_id,user_id)
    REFERENCES student_documents(id,user_id) ON DELETE CASCADE NOT VALID;

ALTER TABLE application_events
  ADD CONSTRAINT application_events_application_owner_fk
    FOREIGN KEY (application_id,user_id)
    REFERENCES applications(id,user_id) ON DELETE CASCADE NOT VALID;

CREATE INDEX applications_owner_active_updated_idx
  ON applications(user_id,updated_at DESC) WHERE archived_at IS NULL;
CREATE INDEX applications_owner_pathway_idx
  ON applications(user_id,pathway_id) WHERE pathway_id IS NOT NULL;
CREATE INDEX applications_owner_university_idx
  ON applications(user_id,university_id) WHERE university_id IS NOT NULL;
CREATE UNIQUE INDEX applications_owner_catalogue_identity_idx
  ON applications(user_id,university_id,coalesce(academic_program_id,'00000000-0000-0000-0000-000000000000'::uuid),coalesce(intake,''))
  WHERE university_id IS NOT NULL AND archived_at IS NULL;
CREATE INDEX application_tasks_owner_application_due_idx
  ON application_tasks(user_id,application_id,due_at) WHERE application_id IS NOT NULL;
