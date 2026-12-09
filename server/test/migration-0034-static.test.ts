import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(new URL('../db/migrations/0034_catalogue_lifecycle_and_readiness_idempotency.sql', import.meta.url), 'utf8');

describe('migration 0034 static safety review', () => {
  it('uses an expression index that keeps NULL and a real zero UUID distinct', () => {
    expect(migration).toContain("COALESCE(application_id::text, '<NULL_APPLICATION>')");
    expect(migration).not.toContain('00000000-0000-0000-0000-000000000000');
  });
  it('scopes idempotency to owner, application and non-null request key', () => {
    expect(migration).toMatch(/ON readiness_assessments\(user_id, COALESCE\(application_id::text, '<NULL_APPLICATION>'\), request_key\)/);
    expect(migration).toContain('WHERE request_key IS NOT NULL');
  });
  it('defines all five lifecycle states and adjacent-state indexes', () => {
    for (const state of ['CANDIDATE', 'VERIFIED', 'IMPORT_READY', 'APPROVED', 'PUBLISHED']) expect(migration).toContain(state);
    expect(migration).toContain('universities_lifecycle_state_idx');
    expect(migration).toContain('academic_programs_lifecycle_state_idx');
    expect(migration).toContain('scholarships_lifecycle_state_idx');
  });
  it('is additive and contains no destructive rollback statements', () => {
    expect(migration).toMatch(/ADD COLUMN IF NOT EXISTS/);
    expect(migration).not.toMatch(/\bDROP\s+(TABLE|DATABASE|SCHEMA)\b/i);
  });
});
