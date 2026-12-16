import { describe, expect, it } from 'vitest';
import { evaluateCatalogueGates, isValidLifecycleTransition } from '../src/modules/catalogue-gates/evaluator.js';
import { recordDuplicateIssuesResolved } from '../src/modules/catalogue-gates/duplicates.js';
import { requiredFieldEvidenceIsBound } from '../src/modules/catalogue-gates/evidence-bindings.js';
import { cataloguePublicFields } from '../src/modules/catalogue-gates/fields.js';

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
  it('scopes unresolved duplicate conflicts to only the named records', () => {
    const unresolved = [{ canonical_entity_id: 'nus-id', candidate_id: 'nus-candidate', reviewer_decision: '' }];
    expect(recordDuplicateIssuesResolved(unresolved, 'synthetic-university-id', 'Synthetic University')).toBe(true);
    expect(recordDuplicateIssuesResolved(unresolved, 'nus-id', 'NUS')).toBe(false);
    expect(recordDuplicateIssuesResolved([{ ...unresolved[0], reviewer_decision: 'REJECT_DUPLICATE' }], 'nus-candidate', 'NUS Candidate')).toBe(true);
  });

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

  it('requires every approved field claim to cite a verified source attached to that record', () => {
    const required = [{fieldName:'official_name',fieldValue:'Example University'}, {fieldName:'country_code',fieldValue:'BD'}];
    const sources = new Set(['source-university']);
    const approved = new Map(required.map(field=>[field.fieldName,{sourceId:'source-university',fieldValue:field.fieldValue}]));
    const evidence = [
      { field_name: 'official_name', field_value:'Example University', source_id: 'source-university', verification_status: 'officially_verified', checked_at: '2026-12-14T00:00:00.000Z' },
      { field_name: 'country_code', field_value:'BD', source_id: 'source-university', verification_status: 'officially_verified', checked_at: '2026-12-14T00:00:00.000Z' },
    ];

    expect(requiredFieldEvidenceIsBound(required, evidence, sources, approved)).toBe(true);
    expect(requiredFieldEvidenceIsBound(required, [{ ...evidence[1], source_id: 'another-record-source' }, evidence[0]], sources, approved)).toBe(false);
    expect(requiredFieldEvidenceIsBound(required, [{ ...evidence[1], source_id: null }, evidence[0]], sources, approved)).toBe(false);
    expect(requiredFieldEvidenceIsBound(required, [{ ...evidence[1], verification_status: 'unverified' }, evidence[0]], sources, approved)).toBe(false);
    expect(requiredFieldEvidenceIsBound(required, evidence, sources, new Map([['official_name',approved.get('official_name')!]]))).toBe(false);
    expect(requiredFieldEvidenceIsBound(required, [{...evidence[0],field_value:'Changed University'},evidence[1]], sources, approved)).toBe(false);
    expect(requiredFieldEvidenceIsBound(required, evidence, new Set(['source-university','other']), new Map([...approved,['official_name',{sourceId:'other',fieldValue:'Example University'}]]))).toBe(false);
    expect(requiredFieldEvidenceIsBound([{fieldName:'official_name',fieldValue:'Changed University'}], evidence, sources, approved)).toBe(false);
  });

  it('reviews all populated public facts without inventing values for empty fields', () => {
    expect(cataloguePublicFields('universities',{official_name:' Example University ',country_code:'BD',website_url:'https://example.invalid',city:null,description:'',internal_note:'private'}))
      .toEqual([{fieldName:'official_name',fieldValue:'Example University'},{fieldName:'country_code',fieldValue:'BD'},{fieldName:'website_url',fieldValue:'https://example.invalid'}]);
    expect(cataloguePublicFields('scholarships',{title:'Fixture award',award_amount:0,deadline:'2027-01-01'}).map(x=>x.fieldName))
      .toEqual(['title','award_amount','deadline']);
  });
});
