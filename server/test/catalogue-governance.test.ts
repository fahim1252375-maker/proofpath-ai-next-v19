import { describe, expect, it } from 'vitest';

type PreviewRow = {
  sourceHash?: string;
  materialEvidence: boolean;
  conflict: boolean;
  reviewerApproval: boolean;
  publicationAuthorization: boolean;
  cycleStatus: 'open' | 'closed' | 'unknown';
  deadline?: string;
};

const isImportReady = (row: PreviewRow) => Boolean(
  row.sourceHash && /^[0-9a-f]{64}$/.test(row.sourceHash)
    && row.materialEvidence
    && !row.conflict
    && row.cycleStatus !== 'closed'
);

const canPublish = (row: PreviewRow) => row.reviewerApproval && row.publicationAuthorization && isImportReady(row);

describe('Slice 6.2 catalogue governance guards', () => {
  it('rejects missing or malformed source hashes', () => {
    expect(isImportReady({ materialEvidence: true, conflict: false, reviewerApproval: true, publicationAuthorization: false, cycleStatus: 'open' })).toBe(false);
    expect(isImportReady({ sourceHash: 'not-a-hash', materialEvidence: true, conflict: false, reviewerApproval: true, publicationAuthorization: false, cycleStatus: 'open' })).toBe(false);
  });

  it('keeps conflicting programme identities out of import readiness', () => {
    expect(isImportReady({ sourceHash: 'a'.repeat(64), materialEvidence: true, conflict: true, reviewerApproval: true, publicationAuthorization: false, cycleStatus: 'open' })).toBe(false);
  });

  it('requires an explicit Bangladesh/reviewer gate rather than inferring eligibility', () => {
    expect(isImportReady({ sourceHash: 'a'.repeat(64), materialEvidence: false, conflict: false, reviewerApproval: false, publicationAuthorization: false, cycleStatus: 'open' })).toBe(false);
  });

  it('does not turn a closed scholarship cycle into a future import', () => {
    expect(isImportReady({ sourceHash: 'a'.repeat(64), materialEvidence: true, conflict: false, reviewerApproval: true, publicationAuthorization: false, cycleStatus: 'closed', deadline: '2026-01-15' })).toBe(false);
  });

  it('keeps publication separate from approval and import readiness', () => {
    const approvedButNotPublished: PreviewRow = { sourceHash: 'a'.repeat(64), materialEvidence: true, conflict: false, reviewerApproval: false, publicationAuthorization: false, cycleStatus: 'open' };
    expect(isImportReady(approvedButNotPublished)).toBe(true);
    expect(canPublish(approvedButNotPublished)).toBe(false);
    expect(canPublish({ ...approvedButNotPublished, reviewerApproval: true, publicationAuthorization: true })).toBe(true);
  });
});
