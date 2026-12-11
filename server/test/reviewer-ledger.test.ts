import { describe, expect, it } from 'vitest';
import { authenticatedAdminId, decisionLedgerEnabled, decisionRequestSchema, recordDecision, verifyTrustedReference, type DecisionRecord, type DecisionRepository, type TrustedManifest } from '../src/modules/catalogue-review/ledger.js';
import { canBecomeImportReady, canPublish, canVerifyEntity } from '../src/modules/catalogue-review/policy.js';
import { requireCsrf } from '../src/auth.js';
import { sha256 } from '../src/lib.js';

const hash = 'a'.repeat(64);
const manifest: TrustedManifest = { claims: [{ claim_id: 'C1', entity_id: 'E1', source_id: 'S1', snapshot_sha256: hash, conflict_status: 'none' }], duplicates: [{ issue_id: 'D1', canonical_entity_id: 'E1', source_ids: 'S1', unresolved_conflicts: 'pending' }], sources: [{ source_id: 'S1', snapshot_sha256: hash }] };
function repository(): DecisionRepository {
  const rows: DecisionRecord[] = [];
  return { latest: async (type, id) => rows.filter((row) => row.reference_type === type && row.reference_id === id).at(-1) ?? null, find: async (id) => rows.find((row) => row.decision_id === id) ?? null, list: async (type, id) => rows.filter((row) => row.reference_type === type && row.reference_id === id), append: async (input) => { const row = { ...input, decision_id: `D${rows.length + 1}`, created_at: new Date().toISOString() }; rows.push(row); return row; } };
}
const request = { referenceType: 'claim' as const, referenceId: 'C1', entityId: 'E1', sourceId: 'S1', decisionType: 'APPROVE_CLAIM' as const, rationale: 'Official source checked', evidenceSha256: hash, auditMetadata: {} };

describe('persistent reviewer decision ledger policy', () => {
  it('rejects anonymous and non-admin reviewer contexts', () => {
    expect(() => authenticatedAdminId(undefined)).toThrow('Authentication required');
    expect(() => authenticatedAdminId({ id: 'u1', role: 'student' })).toThrow('Administrator role required');
    expect(authenticatedAdminId({ id: 'u1', role: 'admin' })).toBe('u1');
  });
  it('enforces CSRF for a state-changing decision request', () => {
    const nextCalls: unknown[] = []; const req = { get: (name: string) => name === 'x-csrf-token' ? 'token' : undefined, cookies: { pp_csrf: 'token' }, sessionCsrfHash: sha256('token') } as never; const res = {} as never;
    requireCsrf(req, res, (error) => nextCalls.push(error)); expect(nextCalls).toEqual([undefined]);
    const missing = { get: () => undefined, cookies: {}, sessionCsrfHash: undefined } as never; requireCsrf(missing, res, (error) => nextCalls.push(error)); expect(nextCalls).toHaveLength(2); expect(nextCalls[1]).toBeTruthy();
  });
  it('defaults to disabled and strips frontend reviewer identity', () => {
    expect(decisionLedgerEnabled({ REVIEW_DECISION_LEDGER_ENABLED: 'false' })).toBe(false);
    const parsed = decisionRequestSchema.safeParse({ ...request, reviewerId: 'impersonated-user' });
    expect(parsed.success).toBe(true); if (parsed.success) expect('reviewerId' in parsed.data).toBe(false);
  });
  it('rejects missing rationale, invalid claim and stale hash', () => {
    expect(decisionRequestSchema.safeParse({ ...request, rationale: 'no' }).success).toBe(false);
    expect(() => verifyTrustedReference(manifest, { ...request, referenceId: 'missing' })).toThrow('Claim reference');
    expect(() => verifyTrustedReference(manifest, { ...request, evidenceSha256: 'b'.repeat(64) })).toThrow('stale');
  });
  it('rejects a conflicting duplicate decision shape', () => {
    expect(() => verifyTrustedReference(manifest, { ...request, referenceType: 'duplicate', referenceId: 'D1', decisionType: 'APPROVE_CLAIM' })).toThrow('Claim decisions');
  });
  it('preserves the NUS quarantine while allowing a hold decision', () => {
    const quarantined: TrustedManifest = { ...manifest, duplicates: [{ ...manifest.duplicates[0], unresolved_conflicts: 'NUS_CONFLICT_QUARANTINED: unresolved source conflict' }] };
    const hold = { ...request, referenceType: 'duplicate' as const, referenceId: 'D1', decisionType: 'REQUEST_MORE_EVIDENCE' as const };
    expect(() => verifyTrustedReference(quarantined, hold)).not.toThrow();
    expect(() => verifyTrustedReference(quarantined, { ...hold, decisionType: 'CONFIRM_DUPLICATE' })).toThrow('remains quarantined');
    expect(() => verifyTrustedReference(quarantined, { ...hold, decisionType: 'REJECT_DUPLICATE' })).toThrow('remains quarantined');
  });
  it('requires an explicit superseding decision for corrections and preserves history', async () => {
    const repo = repository(); const first = await recordDecision(repo, manifest, request, 'admin-1');
    await expect(recordDecision(repo, manifest, request, 'admin-1')).rejects.toThrow('superseding');
    const correction = await recordDecision(repo, manifest, { ...request, rationale: 'Corrected after reviewer recheck', supersedesDecisionId: first.decision_id }, 'admin-1');
    expect(correction.supersedes_decision_id).toBe(first.decision_id); expect((await repo.list('claim', 'C1'))).toHaveLength(2);
  });
  it('keeps verification, import readiness and publication as separate gates', () => {
    expect(canVerifyEntity({ allRequiredClaimsApproved: true, validHashes: true, unresolvedDuplicates: false, bangladeshSupportedOrNotApplicable: true, currentCycleOpen: false })).toBe(false);
    expect(canBecomeImportReady({ materialClaimsSupported: true, validHashes: true, unresolvedConflicts: false, bangladeshSupported: true, reviewerApproved: true, currentCycleOpen: true })).toBe(true);
    expect(canPublish({ importReady: true, publicationAuthorized: false })).toBe(false);
  });
});
