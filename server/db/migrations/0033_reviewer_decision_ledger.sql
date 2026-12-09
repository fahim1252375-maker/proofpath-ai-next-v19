-- Slice 6.4: append-only authenticated reviewer decision ledger.
-- This migration is intentionally prepared only; it must not be applied without owner authorization.

CREATE TABLE reviewer_decision_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_type text NOT NULL CHECK (reference_type IN ('claim','duplicate')),
  reference_id text NOT NULL CHECK (length(reference_id) BETWEEN 1 AND 180),
  entity_id text NOT NULL CHECK (length(entity_id) BETWEEN 1 AND 240),
  reviewer_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  decision_type text NOT NULL CHECK (decision_type IN ('APPROVE_CLAIM','REJECT_CLAIM','REQUEST_MORE_EVIDENCE','CONFIRM_DUPLICATE','REJECT_DUPLICATE')),
  rationale text NOT NULL CHECK (length(btrim(rationale)) BETWEEN 5 AND 4000),
  evidence_sha256 char(64) NOT NULL CHECK (evidence_sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  supersedes_decision_id uuid REFERENCES reviewer_decision_ledger(id) ON DELETE RESTRICT,
  audit_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (id, reference_type, reference_id)
);

CREATE INDEX reviewer_decision_ledger_reference_idx ON reviewer_decision_ledger(reference_type, reference_id, created_at DESC);
CREATE INDEX reviewer_decision_ledger_entity_idx ON reviewer_decision_ledger(entity_id, created_at DESC);
CREATE INDEX reviewer_decision_ledger_reviewer_idx ON reviewer_decision_ledger(reviewer_id, created_at DESC);
CREATE INDEX reviewer_decision_ledger_supersedes_idx ON reviewer_decision_ledger(supersedes_decision_id) WHERE supersedes_decision_id IS NOT NULL;

CREATE FUNCTION prevent_reviewer_decision_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Reviewer decision ledger is append-only; corrections require a superseding decision' USING ERRCODE='55000';
END;
$$;

CREATE TRIGGER reviewer_decision_ledger_append_only
  BEFORE UPDATE OR DELETE ON reviewer_decision_ledger
  FOR EACH ROW EXECUTE FUNCTION prevent_reviewer_decision_mutation();
