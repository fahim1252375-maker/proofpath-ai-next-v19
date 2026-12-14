CREATE TABLE pathfinder_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stage_key text NOT NULL CHECK (stage_key ~ '^pathfinder\.stage\.(0[1-9]|1[0-6])$'),
  stage_order smallint NOT NULL CHECK (stage_order BETWEEN 1 AND 16),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 2 AND 180),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 1200),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high')),
  status text NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started','in_progress','completed','blocked','cancelled')),
  due_date date,
  evidence_title text,
  evidence_url text,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(id,user_id),
  CHECK ((evidence_title IS NULL) = (evidence_url IS NULL)),
  CHECK (evidence_url IS NULL OR evidence_url ~ '^https://[^/]+/')
);
CREATE INDEX pathfinder_tasks_owner_stage_idx ON pathfinder_tasks(user_id,stage_order,status,due_date);

CREATE TABLE pathfinder_task_dependencies (
  user_id uuid NOT NULL,
  task_id uuid NOT NULL,
  prerequisite_task_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,task_id,prerequisite_task_id),
  CHECK (task_id <> prerequisite_task_id),
  FOREIGN KEY(task_id,user_id) REFERENCES pathfinder_tasks(id,user_id) ON DELETE CASCADE,
  FOREIGN KEY(prerequisite_task_id,user_id) REFERENCES pathfinder_tasks(id,user_id) ON DELETE CASCADE
);
CREATE INDEX pathfinder_task_dependencies_prerequisite_idx ON pathfinder_task_dependencies(user_id,prerequisite_task_id);

CREATE TABLE pathfinder_task_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL,
  task_id uuid NOT NULL,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN ('task.created','task.updated')),
  from_status text CHECK (from_status IS NULL OR from_status IN ('not_started','in_progress','completed','blocked','cancelled')),
  to_status text CHECK (to_status IS NULL OR to_status IN ('not_started','in_progress','completed','blocked','cancelled')),
  changes jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(task_id,user_id) REFERENCES pathfinder_tasks(id,user_id) ON DELETE CASCADE
);
CREATE INDEX pathfinder_task_events_owner_task_idx ON pathfinder_task_events(user_id,task_id,created_at DESC);

CREATE FUNCTION mark_pathfinder_account_history_cascade() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('proofpath.task_history_cascade','on',true);
  RETURN OLD;
END;
$$;
CREATE TRIGGER users_pathfinder_history_cascade
  BEFORE DELETE ON users
  FOR EACH ROW EXECUTE FUNCTION mark_pathfinder_account_history_cascade();

CREATE FUNCTION prevent_pathfinder_task_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- A confirmed account deletion may cascade through the user's private data.
  -- Direct history edits/deletes remain prohibited.
  IF current_setting('proofpath.task_history_cascade',true)='on' THEN
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Pathfinder task history is append-only' USING ERRCODE='55000';
END;
$$;
CREATE TRIGGER pathfinder_task_events_append_only
  BEFORE UPDATE OR DELETE ON pathfinder_task_events
  FOR EACH ROW EXECUTE FUNCTION prevent_pathfinder_task_event_mutation();
