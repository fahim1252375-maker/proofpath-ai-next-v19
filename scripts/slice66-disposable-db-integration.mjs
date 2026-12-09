import { execFileSync } from 'node:child_process';

const container = 'proofpath-ai-slice65-rehearsal-rehearsal-db-1';
const sql = String.raw`
\set ON_ERROR_STOP on
INSERT INTO users(id,email,password_hash,role,age_band,terms_accepted_at)
VALUES
  ('11111111-1111-4111-8111-111111111111','slice66-admin@synthetic.proofpath.invalid','synthetic-only','admin','18_plus',now()),
  ('22222222-2222-4222-8222-222222222222','slice66-student@synthetic.proofpath.invalid','synthetic-only','student','18_plus',now())
ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE first_id uuid;
BEGIN
  INSERT INTO reviewer_decision_ledger(reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,audit_metadata)
  VALUES ('claim','synthetic-claim-001','synthetic-entity-001','11111111-1111-4111-8111-111111111111','APPROVE_CLAIM','Synthetic official source reviewed','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','{"synthetic":true}'::jsonb)
  RETURNING id INTO first_id;
  INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata)
  VALUES ('11111111-1111-4111-8111-111111111111','catalogue.reviewer_decision','reviewer_decision',first_id,'{"synthetic":true}'::jsonb);
  INSERT INTO reviewer_decision_ledger(reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,supersedes_decision_id,audit_metadata)
  VALUES ('claim','synthetic-claim-001','synthetic-entity-001','11111111-1111-4111-8111-111111111111','REQUEST_MORE_EVIDENCE','Synthetic correction requires another source','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',first_id,'{"synthetic":true,"correction":true}'::jsonb);
END $$;

DO $$
BEGIN
  BEGIN
    UPDATE reviewer_decision_ledger SET rationale='forbidden mutation' WHERE reference_id='synthetic-claim-001';
    RAISE EXCEPTION 'append-only UPDATE was not rejected';
  EXCEPTION WHEN SQLSTATE '55000' THEN NULL;
  END;
  BEGIN
    DELETE FROM reviewer_decision_ledger WHERE reference_id='synthetic-claim-001';
    RAISE EXCEPTION 'append-only DELETE was not rejected';
  EXCEPTION WHEN SQLSTATE '55000' THEN NULL;
  END;
  BEGIN
    INSERT INTO reviewer_decision_ledger(reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256)
    VALUES ('claim','synthetic-invalid','synthetic-entity-001','11111111-1111-4111-8111-111111111111','APPROVE_CLAIM','Invalid hash','not-a-hash');
    RAISE EXCEPTION 'invalid hash was not rejected';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    DELETE FROM users WHERE id='11111111-1111-4111-8111-111111111111';
    RAISE EXCEPTION 'reviewer foreign key was not enforced';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
END $$;

DO $$
DECLARE migration_count integer; decision_count integer; index_count integer;
BEGIN
  SELECT count(*) INTO migration_count FROM schema_migrations;
  IF migration_count <> 33 THEN RAISE EXCEPTION 'expected 33 migrations, got %', migration_count; END IF;
  IF (SELECT name FROM schema_migrations ORDER BY name DESC LIMIT 1) <> '0033_reviewer_decision_ledger.sql' THEN RAISE EXCEPTION '0033 is not the latest migration'; END IF;
  SELECT count(*) INTO decision_count FROM reviewer_decision_ledger WHERE reference_id='synthetic-claim-001';
  IF decision_count <> 2 THEN RAISE EXCEPTION 'expected two immutable decision rows, got %', decision_count; END IF;
  SELECT count(*) INTO index_count FROM pg_indexes WHERE tablename='reviewer_decision_ledger' AND indexname IN ('reviewer_decision_ledger_reference_idx','reviewer_decision_ledger_entity_idx','reviewer_decision_ledger_reviewer_idx','reviewer_decision_ledger_supersedes_idx');
  IF index_count <> 4 THEN RAISE EXCEPTION 'expected four ledger indexes, got %', index_count; END IF;
END $$;

SELECT json_build_object(
  'synthetic_users', (SELECT count(*) FROM users WHERE id IN ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222')),
  'migration_count', (SELECT count(*) FROM schema_migrations),
  'latest_migration', (SELECT name FROM schema_migrations ORDER BY name DESC LIMIT 1),
  'decision_rows', (SELECT count(*) FROM reviewer_decision_ledger WHERE reference_id='synthetic-claim-001'),
  'audit_rows', (SELECT count(*) FROM audit_events WHERE action='catalogue.reviewer_decision'),
  'append_only_trigger', true,
  'foreign_key_enforced', true,
  'indexes_verified', true
) AS result;
`;
const result = execFileSync('docker', ['exec', '-i', container, 'psql', '-U', 'proofpath_slice65', '-d', 'proofpath_slice65_rehearsal', '-v', 'ON_ERROR_STOP=1', '-tA', '-f', '-'], { input: sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
console.log(result.trim());
