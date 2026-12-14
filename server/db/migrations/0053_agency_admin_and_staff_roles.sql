ALTER TABLE workspace_memberships DROP CONSTRAINT workspace_memberships_role_check;
ALTER TABLE workspace_memberships ADD CONSTRAINT workspace_memberships_role_check
  CHECK (role IN ('owner','admin','manager','counsellor','staff','analyst','student'));

ALTER TABLE workspace_invitations DROP CONSTRAINT workspace_invitations_membership_role_check;
ALTER TABLE workspace_invitations ADD CONSTRAINT workspace_invitations_membership_role_check
  CHECK (membership_role IN ('admin','manager','counsellor','staff','analyst','student'));
