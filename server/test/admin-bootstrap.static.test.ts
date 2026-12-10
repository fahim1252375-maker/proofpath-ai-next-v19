import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('../src/admin-bootstrap.ts', import.meta.url), 'utf8');

describe('owner admin bootstrap safety contract', () => {
  it('requires the explicit owner target and one-time confirmation', () => {
    expect(source).toContain('ADMIN_BOOTSTRAP_OWNER_EMAIL');
    expect(source).toContain('ADMIN_BOOTSTRAP_CONFIRM');
    expect(source).toContain('PROOFPATH-V19-ONE-TIME');
  });

  it('guards database identity, zero-admin state, row locking and verification', () => {
    expect(source).toContain("database !== 'proofpath_ai_v19'");
    expect(source).toContain("role='admin'");
    expect(source).toContain('FOR UPDATE');
    expect(source).toContain('email_verified_at');
    expect(source).toContain("target[0].role !== 'student'");
  });

  it('uses one transaction and writes an auditable action', () => {
    expect(source).toContain("client.query('BEGIN')");
    expect(source).toContain("client.query('COMMIT')");
    expect(source).toContain("client.query('ROLLBACK')");
    expect(source).toContain("'admin.bootstrap'");
  });
});
