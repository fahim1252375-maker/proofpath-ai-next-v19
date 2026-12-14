-- Student portal enquiries are explicitly consented, tenant-scoped workspace
-- records. A partial unique index makes repeat submissions idempotent while an
-- active enquiry for the same student and programme exists.
ALTER TABLE workspace_institution_enquiries
  DROP CONSTRAINT IF EXISTS workspace_institution_enquiries_source_check;

ALTER TABLE workspace_institution_enquiries
  ADD CONSTRAINT workspace_institution_enquiries_source_check
  CHECK (source IN ('institution_website','event','referral','manual','other','student_portal'));

CREATE UNIQUE INDEX workspace_institution_enquiries_student_active_unique
  ON workspace_institution_enquiries(workspace_id,programme_id,created_by)
  WHERE source='student_portal'
    AND status NOT IN ('closed','withdrawn')
    AND created_by IS NOT NULL;
