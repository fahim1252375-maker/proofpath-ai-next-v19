import { Router } from 'express';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { asyncRoute, badRequest, requireUuid } from '../../lib.js';
import { requireAdmin, requireCsrf } from '../../auth.js';
import { persistIngestionRun, persistencePayloadSchema } from './persistence.js';

const router = Router();
const manifestPath = path.resolve(process.cwd(), 'catalogue/research/global/execution-slice-6.19-data-lifecycle-20261207/run_manifest.json');

/** Aggregate offline evidence only; no source rows or private student data are exposed. */
router.get('/summary', async (_req, res) => {
  try {
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as { runId?: string; finishedAt?: string; metrics?: Record<string, number>; inputs?: Array<{ path: string; format: string; sha256: string; bytes: number; status: string }> };
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json({ schema: 'proofpath.data-lifecycle.summary.v1', source: 'offline-manifest', runId: manifest.runId ?? null, finishedAt: manifest.finishedAt ?? null, database_written: false, import_performed: false, publication_performed: false, metrics: manifest.metrics ?? {}, inputs: (manifest.inputs ?? []).map(input => ({ path: input.path, format: input.format, sha256: input.sha256, bytes: input.bytes, status: input.status })) });
  } catch {
    res.status(503).json({ error: { code: 'DATA_LIFECYCLE_UNAVAILABLE', message: 'No offline lifecycle manifest is available.' } });
  }
});

export default router;

/** Persistent ingestion staging is admin-only and review-first. */
export const adminDataLifecycleRouter = Router();
adminDataLifecycleRouter.use(requireAdmin);
adminDataLifecycleRouter.get('/batches', asyncRoute(async (_req, res) => {
  const { query } = await import('../../lib.js');
  const batches = await query`SELECT id,idempotency_key,status,source_count,record_count,database_written,created_at,updated_at FROM ingestion_batches ORDER BY created_at DESC LIMIT 100`;
  res.json({ schema: 'proofpath.data-lifecycle.persistence.v1', database_written: true, publication_performed: false, batches });
}));
adminDataLifecycleRouter.get('/batches/:id', asyncRoute(async (req, res) => {
  const { query } = await import('../../lib.js');
  const id = requireUuid(req.params.id);
  const batches = await query`SELECT id,idempotency_key,status,source_count,record_count,database_written,metadata,created_at,updated_at FROM ingestion_batches WHERE id=${id}`;
  if (!batches.length) return res.status(404).json({ error: { code: 'INGESTION_BATCH_NOT_FOUND', message: 'Ingestion batch not found.' } });
  const [sources, records, findings] = await Promise.all([
    query`SELECT id,source_path,source_format,sha256,bytes,status,error_message,created_at FROM ingestion_source_artifacts WHERE batch_id=${id} ORDER BY created_at`,
    query`SELECT id,stable_key,raw_record,normalized_record,review_state,created_at,updated_at FROM ingestion_records WHERE batch_id=${id} ORDER BY created_at`,
    query`SELECT id,record_id,severity,code,field_name,message,created_at FROM ingestion_quality_findings WHERE batch_id=${id} ORDER BY created_at`,
  ]);
  res.json({ batch: batches[0], sources, records, findings, database_written: true, publication_performed: false });
}));
adminDataLifecycleRouter.post('/batches', requireCsrf, asyncRoute(async (req, res) => {
  const parsed = persistencePayloadSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Provide a bounded, valid ingestion payload. Records remain review-required until human authorization.');
  const result = await persistIngestionRun(req.user!.id, parsed.data);
  res.status(result.idempotent ? 200 : 201).json({ schema: 'proofpath.data-lifecycle.persistence.v1', ...result, database_written: true, publication_performed: false });
}));
