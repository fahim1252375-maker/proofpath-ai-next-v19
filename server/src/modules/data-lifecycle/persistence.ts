import { z } from 'zod';
import { pool } from '../../../db/index.js';

const sha256 = z.string().regex(/^[a-f0-9]{64}$/i, 'SHA-256 must contain 64 hexadecimal characters.');
const format = z.enum(['csv', 'json', 'html', 'xlsx', 'pdf']);

export const persistencePayloadSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(128).regex(/^[A-Za-z0-9._:-]+$/),
  metadata: z.record(z.string(), z.unknown()).default({}),
  inputs: z.array(z.object({ path: z.string().trim().min(1).max(500), format, sha256, bytes: z.number().int().min(0).max(52_428_800), status: z.enum(['parsed', 'failed']), error: z.string().max(2000).optional() })).max(100),
  records: z.array(z.object({ stableKey: z.string().trim().min(1).max(240), raw: z.record(z.string(), z.unknown()), normalized: z.record(z.string(), z.unknown()), reviewState: z.enum(['pending_verification', 'review_required']).default('review_required') })).max(10_000),
  lineage: z.array(z.object({ stableKey: z.string().trim().min(1).max(240), sourcePath: z.string().trim().min(1).max(500), field: z.string().trim().min(1).max(180), rawValue: z.string().max(10_000).nullable().optional(), normalizedValue: z.string().max(10_000).nullable().optional(), reviewState: z.enum(['pending_verification', 'human_review_required', 'verified']).default('pending_verification') })).max(100_000),
  qualityFindings: z.array(z.object({ stableKey: z.string().trim().min(1).max(240).optional(), severity: z.enum(['error', 'warning', 'review_required']), code: z.string().trim().min(1).max(120), field: z.string().trim().max(180).optional(), message: z.string().trim().min(1).max(2000) })).max(100_000),
}).superRefine((value, context) => {
  const keys = new Set<string>();
  for (const [index, record] of value.records.entries()) {
    if (keys.has(record.stableKey)) context.addIssue({ code: z.ZodIssueCode.custom, path: ['records', index, 'stableKey'], message: 'stableKey must be unique within a batch.' });
    keys.add(record.stableKey);
  }
  const inputPaths = new Set(value.inputs.map(input => input.path));
  const lineageKeys = new Set<string>();
  for (const [index, lineage] of value.lineage.entries()) {
    if (!inputPaths.has(lineage.sourcePath)) context.addIssue({ code: z.ZodIssueCode.custom, path: ['lineage', index, 'sourcePath'], message: 'lineage sourcePath must reference an input artifact.' });
    if (!keys.has(lineage.stableKey)) context.addIssue({ code: z.ZodIssueCode.custom, path: ['lineage', index, 'stableKey'], message: 'lineage stableKey must reference a record.' });
    const lineageKey = `${lineage.stableKey}\u0000${lineage.sourcePath}\u0000${lineage.field}`;
    if (lineageKeys.has(lineageKey)) context.addIssue({ code: z.ZodIssueCode.custom, path: ['lineage', index, 'field'], message: 'Lineage field must be unique per record and source artifact.' });
    lineageKeys.add(lineageKey);
  }
});

export type PersistencePayload = z.infer<typeof persistencePayloadSchema>;

export async function persistIngestionRun(initiatedBy: string, payload: PersistencePayload) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Serialize concurrent submissions for the same immutable packet key so the
    // idempotency check remains safe even if an administrator double-clicks.
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [payload.idempotencyKey]);
    const existing = await client.query('SELECT id,status,source_count,record_count,database_written,created_at FROM ingestion_batches WHERE idempotency_key=$1', [payload.idempotencyKey]);
    if (existing.rows[0]) {
      await client.query('COMMIT');
      return { batch: existing.rows[0], idempotent: true };
    }
    const batch = (await client.query(`INSERT INTO ingestion_batches(idempotency_key,initiated_by,status,source_count,record_count,database_written,metadata)
      VALUES($1,$2,'review_required',$3,$4,true,$5::jsonb) RETURNING id,status,source_count,record_count,database_written,created_at`, [payload.idempotencyKey, initiatedBy, payload.inputs.length, payload.records.length, JSON.stringify(payload.metadata)])).rows[0];
    const sourceIds = new Map<string, string>();
    for (const input of payload.inputs) {
      const row = (await client.query(`INSERT INTO ingestion_source_artifacts(batch_id,source_path,source_format,sha256,bytes,status,error_message) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`, [batch.id, input.path, input.format, input.sha256.toLowerCase(), input.bytes, input.status, input.error ?? null])).rows[0];
      sourceIds.set(input.path, row.id);
    }
    const recordIds = new Map<string, string>();
    for (const record of payload.records) {
      const row = (await client.query(`INSERT INTO ingestion_records(batch_id,stable_key,raw_record,normalized_record,review_state) VALUES($1,$2,$3::jsonb,$4::jsonb,$5) RETURNING id`, [batch.id, record.stableKey, JSON.stringify(record.raw), JSON.stringify(record.normalized), record.reviewState])).rows[0];
      recordIds.set(record.stableKey, row.id);
    }
    for (const lineage of payload.lineage) await client.query(`INSERT INTO ingestion_lineage(record_id,source_artifact_id,field_name,raw_value,normalized_value,review_state) VALUES($1,$2,$3,$4,$5,$6)`, [recordIds.get(lineage.stableKey), sourceIds.get(lineage.sourcePath), lineage.field, lineage.rawValue ?? null, lineage.normalizedValue ?? null, lineage.reviewState]);
    for (const finding of payload.qualityFindings) await client.query(`INSERT INTO ingestion_quality_findings(batch_id,record_id,severity,code,field_name,message) VALUES($1,$2,$3,$4,$5,$6)`, [batch.id, finding.stableKey ? recordIds.get(finding.stableKey) : null, finding.severity, finding.code, finding.field ?? null, finding.message]);
    await client.query(`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'ingestion.batch.persisted','ingestion_batch',$2,$3::jsonb)`, [initiatedBy, batch.id, JSON.stringify({ idempotencyKey: payload.idempotencyKey, sourceCount: payload.inputs.length, recordCount: payload.records.length, databaseWritten: true, publicationPerformed: false })]);
    await client.query('COMMIT');
    return { batch, idempotent: false };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}
