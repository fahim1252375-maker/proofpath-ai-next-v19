-- Workspace-scoped agency prospect records. These are agency-entered notes,
-- not verified student identities, contact consent, enrolment, or revenue.
CREATE TABLE workspace_agency_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES customer_workspaces(id) ON DELETE CASCADE,
  contact_name text NOT NULL CHECK (length(btrim(contact_name)) BETWEEN 2 AND 160),
  contact_email text CHECK (contact_email IS NULL OR (contact_email=lower(btrim(contact_email)) AND length(contact_email)<=254)),
  organization_name text CHECK (organization_name IS NULL OR length(btrim(organization_name))<=160),
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('referral','agency_website','event','manual','other')),
  stage text NOT NULL DEFAULT 'new' CHECK (stage IN ('new','contacted','qualified','consultation','application_support','converted','lost')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high')),
  contact_permission text NOT NULL DEFAULT 'unconfirmed' CHECK (contact_permission IN ('unconfirmed','requested_contact','do_not_contact')),
  interest_country char(2) CHECK (interest_country IS NULL OR interest_country ~ '^[A-Z]{2}$'),
  interest_area text CHECK (interest_area IS NULL OR length(btrim(interest_area))<=160),
  assigned_counsellor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workspace_agency_leads_workspace_id_id_key UNIQUE(workspace_id,id)
);
CREATE UNIQUE INDEX workspace_agency_leads_email_unique
  ON workspace_agency_leads(workspace_id,lower(contact_email)) WHERE contact_email IS NOT NULL;
CREATE INDEX workspace_agency_leads_stage_idx ON workspace_agency_leads(workspace_id,stage,created_at DESC);
CREATE INDEX workspace_agency_leads_counsellor_idx ON workspace_agency_leads(workspace_id,assigned_counsellor_id,stage,updated_at DESC);

CREATE TABLE workspace_agency_lead_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  lead_id uuid NOT NULL,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  activity_type text NOT NULL CHECK (activity_type IN ('note','call','meeting','email','stage_change','assignment','system')),
  content text NOT NULL CHECK (length(btrim(content)) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(workspace_id,lead_id) REFERENCES workspace_agency_leads(workspace_id,id) ON DELETE CASCADE
);
CREATE INDEX workspace_agency_lead_activity_timeline_idx
  ON workspace_agency_lead_activities(workspace_id,lead_id,created_at DESC);

CREATE TABLE workspace_agency_follow_up_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  lead_id uuid NOT NULL,
  assigned_counsellor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 2 AND 180),
  due_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(workspace_id,lead_id) REFERENCES workspace_agency_leads(workspace_id,id) ON DELETE CASCADE,
  CHECK (completed_at IS NULL OR completed_at>=created_at)
);
CREATE INDEX workspace_agency_follow_up_open_due_idx
  ON workspace_agency_follow_up_tasks(workspace_id,assigned_counsellor_id,due_at)
  WHERE completed_at IS NULL;

CREATE FUNCTION guard_workspace_agency_crm_record() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target_workspace uuid; target_type text; target_status text; counsellor uuid;
BEGIN
  target_workspace := NEW.workspace_id;
  SELECT workspace_type,status INTO target_type,target_status FROM customer_workspaces WHERE id=target_workspace;
  IF NOT FOUND OR target_type<>'agency' OR (target_status<>'active' AND (TG_OP='INSERT' OR NEW.assigned_counsellor_id IS NOT NULL)) THEN
    RAISE EXCEPTION 'Active agency workspace required' USING ERRCODE='23514';
  END IF;
  counsellor := NEW.assigned_counsellor_id;
  IF counsellor IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM workspace_memberships
     WHERE workspace_id=target_workspace AND user_id=counsellor AND role='counsellor' AND status='active'
  ) THEN
    RAISE EXCEPTION 'An active counsellor in this workspace is required' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER workspace_agency_leads_guard
  BEFORE INSERT OR UPDATE OF workspace_id,assigned_counsellor_id ON workspace_agency_leads
  FOR EACH ROW EXECUTE FUNCTION guard_workspace_agency_crm_record();
CREATE TRIGGER workspace_agency_follow_up_tasks_guard
  BEFORE INSERT OR UPDATE OF workspace_id,assigned_counsellor_id ON workspace_agency_follow_up_tasks
  FOR EACH ROW EXECUTE FUNCTION guard_workspace_agency_crm_record();

CREATE FUNCTION clear_agency_crm_assignments_after_membership_removal() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE lead_row record;
BEGIN
  IF OLD.role='counsellor' THEN
    FOR lead_row IN
      UPDATE workspace_agency_leads SET assigned_counsellor_id=NULL,updated_at=now()
       WHERE workspace_id=OLD.workspace_id AND assigned_counsellor_id=OLD.user_id
       RETURNING id
    LOOP
      INSERT INTO workspace_agency_lead_activities(workspace_id,lead_id,actor_id,activity_type,content)
      VALUES(OLD.workspace_id,lead_row.id,NULL,'assignment','Counsellor membership ended; lead assignment cleared.');
      INSERT INTO workspace_events(workspace_id,actor_id,event_type,target_type,target_id,metadata)
      VALUES(OLD.workspace_id,NULL,'agency.crm.counsellor_removed','agency_crm_lead',lead_row.id,'{"assignment_cleared":true}'::jsonb);
    END LOOP;
    UPDATE workspace_agency_follow_up_tasks SET assigned_counsellor_id=NULL,updated_at=now()
     WHERE workspace_id=OLD.workspace_id AND assigned_counsellor_id=OLD.user_id;
  END IF;
  RETURN OLD;
END;
$$;
CREATE TRIGGER workspace_agency_crm_counsellor_cleanup
  AFTER DELETE ON workspace_memberships
  FOR EACH ROW EXECUTE FUNCTION clear_agency_crm_assignments_after_membership_removal();

CREATE FUNCTION prevent_workspace_agency_activity_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' AND pg_trigger_depth()>1 THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'Agency CRM activity history is append-only' USING ERRCODE='55000';
END;
$$;
CREATE TRIGGER workspace_agency_lead_activities_append_only
  BEFORE UPDATE OR DELETE ON workspace_agency_lead_activities
  FOR EACH ROW EXECUTE FUNCTION prevent_workspace_agency_activity_mutation();
