-- Extend the existing application task system for account-scoped daily actions.
-- Applications remain optional; linked records must belong to the same student.
ALTER TABLE application_tasks
  ADD COLUMN pathway_id uuid,
  ADD COLUMN scholarship_id uuid REFERENCES scholarships(id) ON DELETE SET NULL,
  ADD COLUMN personal_opportunity_id uuid,
  ADD COLUMN archived_at timestamptz,
  ADD CONSTRAINT application_tasks_pathway_owner_fk
    FOREIGN KEY (pathway_id,user_id)
    REFERENCES study_pathways(id,user_id) ON DELETE SET NULL (pathway_id),
  ADD CONSTRAINT application_tasks_personal_opportunity_owner_fk
    FOREIGN KEY (personal_opportunity_id,user_id)
    REFERENCES personal_opportunities(id,user_id) ON DELETE SET NULL (personal_opportunity_id);

CREATE INDEX application_tasks_owner_active_due_idx
  ON application_tasks(user_id,due_at,priority) WHERE archived_at IS NULL;
CREATE INDEX application_tasks_owner_pathway_idx
  ON application_tasks(user_id,pathway_id,due_at) WHERE pathway_id IS NOT NULL AND archived_at IS NULL;
CREATE INDEX application_tasks_owner_scholarship_idx
  ON application_tasks(user_id,scholarship_id,due_at) WHERE scholarship_id IS NOT NULL AND archived_at IS NULL;

CREATE TABLE application_task_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL,
  task_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('task.created','task.updated','task.completed','task.reopened','task.postponed','task.archived')),
  before_state jsonb NOT NULL DEFAULT '{}'::jsonb,
  after_state jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (task_id,user_id) REFERENCES application_tasks(id,user_id) ON DELETE CASCADE
);
CREATE INDEX application_task_events_owner_recent_idx
  ON application_task_events(user_id,created_at DESC);
CREATE INDEX application_task_events_owner_task_idx
  ON application_task_events(user_id,task_id,created_at DESC);

CREATE FUNCTION prevent_application_task_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('proofpath.task_history_cascade',true)='on' THEN
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Application task history is append-only' USING ERRCODE='55000';
END;
$$;
CREATE TRIGGER application_task_events_append_only
  BEFORE UPDATE OR DELETE ON application_task_events
  FOR EACH ROW EXECUTE FUNCTION prevent_application_task_event_mutation();

-- Track recently opened private opportunities without storing search terms or notes.
CREATE TABLE student_recent_opportunity_accesses (
  user_id uuid NOT NULL,
  opportunity_id uuid NOT NULL,
  accessed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id,opportunity_id),
  FOREIGN KEY (opportunity_id,user_id)
    REFERENCES personal_opportunities(id,user_id) ON DELETE CASCADE
);
CREATE INDEX student_recent_opportunity_accesses_owner_idx
  ON student_recent_opportunity_accesses(user_id,accessed_at DESC);
