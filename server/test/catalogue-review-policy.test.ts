import { describe, expect, it } from 'vitest';
import { canBecomeImportReady, canPublish, validateReviewerDecision } from '../src/modules/catalogue-review/policy.js';

describe('catalogue reviewer decision policy', () => {
  it('requires reviewer identity, timestamp, rationale and a reference', () => {
    expect(validateReviewerDecision({ decision: 'approve' })).toEqual({ valid: false, errors: expect.arrayContaining(['reviewer identity is required', 'decision timestamp is required', 'rationale is required', 'claim or identity reference is required']) });
    expect(validateReviewerDecision({ decision: 'approve', reviewerId: 'admin-1', timestamp: '2026-12-07T00:00:00Z', rationale: 'Checked official source', reference: 'S62-C001' }).valid).toBe(true);
  });
  it('blocks import readiness until every gate is satisfied', () => {
    const base = { materialClaimsSupported: true, validHashes: true, unresolvedConflicts: false, bangladeshSupported: true, reviewerApproved: true, currentCycleOpen: true };
    expect(canBecomeImportReady(base)).toBe(true);
    expect(canBecomeImportReady({ ...base, unresolvedConflicts: true })).toBe(false);
    expect(canBecomeImportReady({ ...base, currentCycleOpen: false })).toBe(false);
  });
  it('keeps publication separate from approval', () => {
    expect(canPublish({ importReady: true, publicationAuthorized: false })).toBe(false);
    expect(canPublish({ importReady: true, publicationAuthorized: true })).toBe(true);
  });
});
