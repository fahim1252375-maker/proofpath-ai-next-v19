-- Local-safe agency/institution workspace foundation. Creating a workspace
-- does not verify an organization, establish a partnership, or grant access to
-- student data. User-facing access is always checked by server membership.
CREATE TABLE customer_workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 160),
  workspace_type text NOT NULL CHECK (workspace_type IN ('agency','institution')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','closed')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX customer_workspaces_creator_idx ON customer_workspaces(created_by,created_at DESC);

CREATE TABLE workspace_memberships (
  id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  workspace_id uuid NOT NULL REFERENCES customer_workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner','manager','counsellor','analyst','student')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  invited_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(workspace_id,user_id)
);
CREATE INDEX workspace_memberships_user_idx ON workspace_memberships(user_id,status,created_at DESC);
CREATE INDEX workspace_memberships_workspace_role_idx ON workspace_memberships(workspace_id,role,status);

CREATE TABLE workspace_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES customer_workspaces(id) ON DELETE CASCADE,
  email text NOT NULL CHECK (email = lower(email) AND length(email) <= 254),
  membership_role text NOT NULL CHECK (membership_role IN ('manager','counsellor','analyst','student')),
  token_sha256 char(64) NOT NULL UNIQUE CHECK (token_sha256 ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','revoked','expired')),
  invited_by uuid NOT NULL,
  accepted_by uuid REFERENCES users(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > created_at),
  CHECK ((status='accepted') = (accepted_at IS NOT NULL))
);
CREATE UNIQUE INDEX workspace_invitations_pending_email_idx ON workspace_invitations(workspace_id,email) WHERE status='pending';
CREATE INDEX workspace_invitations_workspace_idx ON workspace_invitations(workspace_id,status,created_at DESC);

CREATE TABLE workspace_student_assignments (
  workspace_id uuid NOT NULL,
  student_user_id uuid NOT NULL,
  counsellor_user_id uuid NOT NULL,
  assigned_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(workspace_id,student_user_id),
  FOREIGN KEY(workspace_id,student_user_id) REFERENCES workspace_memberships(workspace_id,user_id) ON DELETE CASCADE,
  FOREIGN KEY(workspace_id,counsellor_user_id) REFERENCES workspace_memberships(workspace_id,user_id) ON DELETE CASCADE
);
CREATE INDEX workspace_student_assignments_counsellor_idx ON workspace_student_assignments(workspace_id,counsellor_user_id,created_at DESC);

CREATE TABLE workspace_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES customer_workspaces(id) ON DELETE CASCADE,
  actor_id uuid,
  event_type text NOT NULL CHECK (length(event_type) BETWEEN 1 AND 80),
  target_type text NOT NULL CHECK (length(target_type) BETWEEN 1 AND 80),
  target_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX workspace_events_workspace_created_idx ON workspace_events(workspace_id,created_at DESC);

-- Membership removal revokes invitations created by that member. Account
-- deletion also cascades memberships; close any workspace left without an owner.
CREATE FUNCTION workspace_membership_cleanup() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE revoked_count integer;
BEGIN
  UPDATE workspace_invitations SET status='revoked'
   WHERE workspace_id=OLD.workspace_id AND invited_by=OLD.user_id AND status='pending';
  GET DIAGNOSTICS revoked_count = ROW_COUNT;
  IF revoked_count > 0 THEN
    INSERT INTO workspace_events(workspace_id,actor_id,event_type,target_type,target_id,metadata)
    VALUES(OLD.workspace_id,OLD.user_id,'workspace.invitations.revoked.member_removed','membership',OLD.user_id,jsonb_build_object('count',revoked_count));
  END IF;
  IF OLD.role='owner' THEN
    -- Serialize concurrent owner deletions before counting remaining owners.
    PERFORM 1 FROM customer_workspaces WHERE id=OLD.workspace_id FOR UPDATE;
  END IF;
  IF OLD.role='owner' AND NOT EXISTS (
    SELECT 1 FROM workspace_memberships
     WHERE workspace_id=OLD.workspace_id AND role='owner' AND status='active'
  ) THEN
    UPDATE customer_workspaces SET status='closed',updated_at=now()
     WHERE id=OLD.workspace_id AND status='active';
    IF FOUND THEN
      INSERT INTO workspace_events(workspace_id,actor_id,event_type,target_type,target_id,metadata)
      VALUES(OLD.workspace_id,NULL,'workspace.closed.last_owner_removed','workspace',OLD.workspace_id,'{}'::jsonb);
    END IF;
  END IF;
  RETURN OLD;
END;
$$;
CREATE TRIGGER workspace_membership_cleanup_after_delete AFTER DELETE ON workspace_memberships
  FOR EACH ROW EXECUTE FUNCTION workspace_membership_cleanup();

CREATE FUNCTION prevent_workspace_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Account/workspace deletion may cascade through the ledger as part of an
  -- authorized privacy deletion. Direct updates/deletes remain prohibited.
  IF TG_OP='DELETE' AND pg_trigger_depth()>1 THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'Workspace event history is append-only' USING ERRCODE='55000';
END;
$$;
CREATE TRIGGER workspace_events_append_only BEFORE UPDATE OR DELETE ON workspace_events
  FOR EACH ROW EXECUTE FUNCTION prevent_workspace_event_mutation();
