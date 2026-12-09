import { describe, expect, it } from 'vitest';
import { evaluateCatalogueGates, isValidLifecycleTransition } from '../src/modules/catalogue-gates/evaluator.js';

const complete = {
  officialEvidenceCurrent: true,
  validSourceHashes: true,
  requiredClaimsVerified: true,
  namedReviewerDecision: true,
  duplicateRelationshipsResolved: true,
  materialConflictsResolved: true,
  bangladeshEvidence: 'supported' as const,
  cycleStatus: 'open' as const,
  requiredFieldsComplete: true,
  humanApproval: true,
  publicationAuthorization: true,
  finalValidationPassed: true,
};

describe('unified catalogue lifecycle gates', () => {
  it('requires each promotion gate independently', () => {
    const evaluation = evaluateCatalogueGates(complete);
    expect(evaluation.highestAllowedState).toBe('PUBLISHED');
    expect(evaluation.gates.VERIFIED.allowed).toBe(true);
    expect(evaluation.gates.IMPORT_READY.allowed).toBe(true);
    expect(evaluation.gates.APPROVED.allowed).toBe(true);
    expect(evaluation.gates.PUBLISHED.allowed).toBe(true);
  });

  it('keeps unknown Bangladesh evidence out of import readiness', () => {
    const evaluation = evaluateCatalogueGates({ ...complete, bangladeshEvidence: 'unknown' });
    expect(evaluation.gates.VERIFIED.allowed).toBe(true);
    expect(evaluation.gates.IMPORT_READY.allowed).toBe(false);
    expect(evaluation.gates.IMPORT_READY.reasons.join(' ')).toContain('Bangladesh');
    expect(evaluation.highestAllowedState).toBe('VERIFIED');
  });

  it('requires separate approval and publication authorization', () => {
    const evaluation = evaluateCatalogueGates({ ...complete, humanApproval: false, publicationAuthorization: false });
    expect(evaluation.gates.IMPORT_READY.allowed).toBe(true);
    expect(evaluation.gates.APPROVED.allowed).toBe(false);
    expect(evaluation.gates.PUBLISHED.allowed).toBe(false);
  });

  it('only permits adjacent lifecycle transitions', () => {
    expect(isValidLifecycleTransition('CANDIDATE', 'VERIFIED')).toBe(true);
    expect(isValidLifecycleTransition('VERIFIED', 'IMPORT_READY')).toBe(true);
    expect(isValidLifecycleTransition('CANDIDATE', 'PUBLISHED')).toBe(false);
    expect(isValidLifecycleTransition('PUBLISHED', 'APPROVED')).toBe(false);
  });
});
