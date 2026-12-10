import { describe, expect, it } from 'vitest';
import { buildResearchImportPlan, loadResearchReviewPacket } from '../src/modules/research-review/packet.js';

describe('V19 administrator research review packet', () => {
  it('loads all 71 candidates with separate governance states and no writes', async () => {
    const packet = await loadResearchReviewPacket();
    expect(packet.counts).toMatchObject({ universities: 30, programmes: 25, scholarships: 16, total: 71, reviewRequired: 71, verified: 0, importReady: 0, approved: 0, published: 0 });
    expect(packet.database_written).toBe(false);
    expect(packet.import_performed).toBe(false);
    expect(packet.publication_performed).toBe(false);
    expect(packet.candidates).toHaveLength(71);
    expect(packet.candidates.every((candidate) => candidate.reviewState === 'review_required' && candidate.verificationStatus === 'not_verified' && candidate.importReady === false && candidate.publicStatus === 'unpublished')).toBe(true);
  });

  it('preserves evidence integrity and labels the older Slice 6.3 packet', async () => {
    const packet = await loadResearchReviewPacket();
    expect(packet.provenance.manifestVerification.hashesPass).toBe(true);
    expect(packet.historicalSlice63.label).toContain('Historical Slice 6.3');
    expect(packet.historicalSlice63.candidateCount).toBe(12);
    expect(packet.historicalSlice63.integrityPass).toBe(true);
    expect(packet.historicalSlice63.sha256sums.failures).toEqual([]);
    expect(packet.counts.nusConflicts).toBeGreaterThan(0);
    expect(packet.nusConflicts.every((row) => row.import_ready === 'no')).toBe(true);
  });

  it('emits a non-promoting import-readiness plan for every candidate', async () => {
    const plan = buildResearchImportPlan(await loadResearchReviewPacket());
    expect(plan.transitions).toEqual(['CANDIDATE', 'VERIFIED', 'IMPORT_READY', 'APPROVED', 'PUBLISHED']);
    expect(plan.records).toHaveLength(71);
    expect(plan.records.every((record) => record.currentState === 'CANDIDATE' && record.nextTransition === 'VERIFIED' && !record.importReady && !record.approved && !record.published && record.blockers.length > 0)).toBe(true);
    expect(plan.database_written).toBe(false);
    expect(plan.import_performed).toBe(false);
    expect(plan.publication_performed).toBe(false);
  });
});
