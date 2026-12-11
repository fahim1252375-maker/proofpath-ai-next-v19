import { Router } from 'express';
import { requireAdmin, requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, query } from '../../lib.js';
import { persistIngestionRun, persistencePayloadSchema } from '../data-lifecycle/persistence.js';
import { buildResearchImportPlan, buildResearchPersistencePayload, loadResearchReviewPacket } from './packet.js';

const router = Router();
router.use(requireAuth, requireAdmin);

async function getResearchPersistenceState(idempotencyKey: string, expected: { sourceCount: number; recordCount: number; lineageCount: number; qualityFindingCount: number }) {
  const batches = await query<{
    id: string;
    status: string;
    source_count: number;
    record_count: number;
    database_written: boolean;
    created_at: string;
    updated_at: string;
  }>`SELECT id,status,source_count,record_count,database_written,created_at,updated_at FROM ingestion_batches WHERE idempotency_key=${idempotencyKey} LIMIT 1`;
  const batch = batches[0] ?? null;
  if (!batch) {
    return {
      enabled: true,
      mode: 'review_queue_only',
      state: 'not_staged',
      databaseWritten: false,
      reason: 'Candidates are available in the offline packet. Staging writes only to the private ingestion review queue; it does not create catalogue records or publish anything.',
      batch: null,
      counts: expected,
    };
  }
  const counts = await query<{
    source_count: number;
    record_count: number;
    lineage_count: number;
    quality_finding_count: number;
  }>`SELECT
    (SELECT count(*)::int FROM ingestion_source_artifacts WHERE batch_id=${batch.id}) AS source_count,
    (SELECT count(*)::int FROM ingestion_records WHERE batch_id=${batch.id}) AS record_count,
    (SELECT count(*)::int FROM ingestion_lineage l JOIN ingestion_records r ON r.id=l.record_id WHERE r.batch_id=${batch.id}) AS lineage_count,
    (SELECT count(*)::int FROM ingestion_quality_findings WHERE batch_id=${batch.id}) AS quality_finding_count`;
  const totals = counts[0] ?? { source_count: 0, record_count: 0, lineage_count: 0, quality_finding_count: 0 };
  return {
    enabled: true,
    mode: 'review_queue_only',
    state: batch.status,
    databaseWritten: batch.database_written,
    reason: 'The research packet is persisted in the private ingestion review queue. All candidate records remain review-required; no catalogue import, approval or publication has occurred.',
    batch,
    counts: {
      sourceCount: totals.source_count,
      recordCount: totals.record_count,
      lineageCount: totals.lineage_count,
      qualityFindingCount: totals.quality_finding_count,
    },
  };
}

router.get('/packet', asyncRoute(async (_req, res) => {
  const [packet, payload] = await Promise.all([loadResearchReviewPacket(), buildResearchPersistencePayload()]);
  const persistence = await getResearchPersistenceState(payload.idempotencyKey, {
    sourceCount: payload.inputs.length,
    recordCount: payload.records.length,
    lineageCount: payload.lineage.length,
    qualityFindingCount: payload.qualityFindings.length,
  });
  res.json({
    ...packet,
    database_written: persistence.databaseWritten,
    import_performed: false,
    publication_performed: false,
    persistence,
  });
}));

router.get('/import-plan', asyncRoute(async (_req, res) => {
  const packet = await loadResearchReviewPacket();
  res.json(buildResearchImportPlan(packet));
}));

/** Stage the exact source-backed packet for administrator review only. */
router.post('/persist', requireCsrf, asyncRoute(async (req, res) => {
  const candidatePayload = await buildResearchPersistencePayload();
  const parsed = persistencePayloadSchema.safeParse(candidatePayload);
  if (!parsed.success) throw badRequest('The preserved research packet failed persistence validation; no records were written.');
  const result = await persistIngestionRun(req.user!.id, parsed.data);
  const persistence = await getResearchPersistenceState(parsed.data.idempotencyKey, {
    sourceCount: parsed.data.inputs.length,
    recordCount: parsed.data.records.length,
    lineageCount: parsed.data.lineage.length,
    qualityFindingCount: parsed.data.qualityFindings.length,
  });
  res.status(result.idempotent ? 200 : 201).json({
    schema: 'proofpath.v19.research-review.persistence.v1',
    batch: result.batch,
    idempotent: result.idempotent,
    persistence,
    database_written: true,
    import_performed: false,
    publication_performed: false,
  });
}));

export default router;
