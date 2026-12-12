import { Router } from 'express';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { requireAuth, requireCsrf } from '../../auth.js';
import { pool } from '../../../db/index.js';
import { asyncRoute, badRequest, notFound, query, requireUuid } from '../../lib.js';

const router = Router();
router.use(requireAuth);
const categories = ['passport','national_id','ssc_certificate','hsc_certificate','transcript','bachelors_document','english_test','recommendation_letter','cv','sop','motivation_letter','research_document','financial_document','scholarship_document','admission_letter','visa_document','other'] as const;
const allowedMime = new Set(['application/pdf','image/png','image/jpeg','text/plain','application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
const safeName = (value: string) => value.replace(/[\\/\0]/g, '_').replace(/[^a-zA-Z0-9._() -]/g, '_').slice(0, 180) || 'document';
const owned = async (id: string, userId: string) => {
  const rows = await query<any>`SELECT id,user_id,file_name,category,mime_type,size_bytes,sha256,expires_at,created_at,updated_at FROM student_documents WHERE id=${id} AND user_id=${userId} AND deleted_at IS NULL`;
  return rows[0];
};
const decode = (value: string) => {
  const raw = value.includes(',') ? value.slice(value.indexOf(',') + 1) : value;
  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(raw)) throw badRequest('The document payload is not valid base64.');
  const content = Buffer.from(raw, 'base64');
  if (!content.length || content.length > 5 * 1024 * 1024) throw badRequest('Documents must be between 1 byte and 5 MB.');
  return content;
};
const metadata = (row: any) => ({ id: row.id, file_name: row.file_name, category: row.category, mime_type: row.mime_type, size_bytes: row.size_bytes, sha256: row.sha256, expires_at: row.expires_at, created_at: row.created_at, updated_at: row.updated_at });

router.get('/', asyncRoute(async (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : null;
  const search = typeof req.query.q === 'string' ? `%${req.query.q}%` : null;
  const rows = await query<any>`SELECT id,file_name,category,mime_type,size_bytes,sha256,expires_at,created_at,updated_at FROM student_documents WHERE user_id=${req.user!.id} AND deleted_at IS NULL AND (${category == null} OR category=${category ?? ''}) AND (${search == null} OR file_name ILIKE ${search ?? ''}) ORDER BY created_at DESC`;
  const usage = await query<any>`SELECT coalesce(sum(size_bytes),0)::int AS bytes,count(*)::int AS files FROM student_documents WHERE user_id=${req.user!.id} AND deleted_at IS NULL`;
  res.json({ documents: rows, usage: usage[0] ?? { bytes: 0, files: 0 }, categories });
}));

router.post('/', requireCsrf, asyncRoute(async (req, res) => {
  const parsed = z.object({ fileName: z.string().trim().min(1).max(180), category: z.enum(categories), mimeType: z.string().trim().max(160), contentBase64: z.string().min(4).max(7_000_000), expiresAt: z.string().date().nullable().optional() }).safeParse(req.body);
  if (!parsed.success) throw badRequest('Provide a file name, supported category, MIME type and file content.');
  if (!allowedMime.has(parsed.data.mimeType)) throw badRequest('This file type is not supported. Use PDF, PNG, JPEG, DOCX or plain text.');
  const content = decode(parsed.data.contentBase64);
  const digest = createHash('sha256').update(content).digest('hex');
  const rows = await query<any>`INSERT INTO student_documents(user_id,file_name,category,mime_type,size_bytes,sha256,content,expires_at) VALUES(${req.user!.id},${safeName(parsed.data.fileName)},${parsed.data.category},${parsed.data.mimeType},${content.length},${digest},${content},${parsed.data.expiresAt ?? null}) RETURNING id,file_name,category,mime_type,size_bytes,sha256,expires_at,created_at,updated_at`;
  await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},'student_document.uploaded','student_document',${rows[0].id},${JSON.stringify({category: parsed.data.category, mimeType: parsed.data.mimeType, sizeBytes: content.length})}::jsonb)`;
  res.status(201).json({ document: rows[0] });
}));

router.get('/:id', asyncRoute(async (req, res) => { const id = requireUuid(req.params.id); const document = await owned(id, req.user!.id); if (!document) throw notFound('Document not found'); const extractions = await query`SELECT id,provider,status,fields,confidence,uncertainties,provenance,confirmed_at,created_at,updated_at FROM document_extractions WHERE document_id=${id} AND user_id=${req.user!.id} ORDER BY created_at DESC`; const versions = await query`SELECT id,file_name,mime_type,size_bytes,sha256,created_at FROM student_document_versions WHERE document_id=${id} AND user_id=${req.user!.id} ORDER BY created_at DESC`; res.json({ document, extractions, versions }); }));

router.get('/:id/download', asyncRoute(async (req, res) => { const id = requireUuid(req.params.id); const rows = await query<any>`SELECT file_name,mime_type,content FROM student_documents WHERE id=${id} AND user_id=${req.user!.id} AND deleted_at IS NULL`; if (!rows.length) throw notFound('Document not found'); await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},'student_document.downloaded','student_document',${id},'{}'::jsonb)`; res.setHeader('Content-Type', rows[0].mime_type); res.setHeader('Content-Disposition', `attachment; filename="${safeName(rows[0].file_name)}"`); res.setHeader('Cache-Control','private, no-store'); res.send(rows[0].content); }));

router.post('/:id/versions', requireCsrf, asyncRoute(async (req, res) => { const id = requireUuid(req.params.id); const document = await owned(id, req.user!.id); if (!document) throw notFound('Document not found'); const parsed = z.object({ fileName: z.string().trim().min(1).max(180), mimeType: z.string().trim().max(160), contentBase64: z.string().min(4).max(7_000_000), expiresAt: z.string().date().nullable().optional() }).safeParse(req.body); if (!parsed.success || !allowedMime.has(parsed.data.mimeType)) throw badRequest('Provide a supported version file.'); const content = decode(parsed.data.contentBase64); const digest = createHash('sha256').update(content).digest('hex'); await query`INSERT INTO student_document_versions(document_id,user_id,file_name,mime_type,size_bytes,sha256,content) SELECT id,user_id,file_name,mime_type,size_bytes,sha256,content FROM student_documents WHERE id=${id}`; const rows = await query<any>`UPDATE student_documents SET file_name=${safeName(parsed.data.fileName)},mime_type=${parsed.data.mimeType},size_bytes=${content.length},sha256=${digest},content=${content},expires_at=${parsed.data.expiresAt ?? null},updated_at=now() WHERE id=${id} AND user_id=${req.user!.id} RETURNING id,file_name,category,mime_type,size_bytes,sha256,expires_at,created_at,updated_at`; res.status(201).json({ document: rows[0] }); }));

router.post('/:id/extractions', requireCsrf, asyncRoute(async (req, res) => { const id = requireUuid(req.params.id); const document = await owned(id, req.user!.id); if (!document) throw notFound('Document not found'); const parsed = z.object({ consent: z.literal(true), fields: z.record(z.string(), z.string().max(500)).optional() }).safeParse(req.body); if (!parsed.success) throw badRequest('Explicit consent is required before document analysis.'); const fields = parsed.data.fields ?? {}; const rows = await query<any>`INSERT INTO document_extractions(document_id,user_id,provider,status,fields,confidence,uncertainties,provenance) VALUES(${id},${req.user!.id},'manual','manual_required',${JSON.stringify(fields)}::jsonb,NULL,'["No OCR provider is configured; review all values manually."]'::jsonb,${JSON.stringify({sourceDocumentId:id,method:'manual'})}::jsonb) RETURNING id,provider,status,fields,confidence,uncertainties,provenance,confirmed_at,created_at,updated_at`; await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},'student_document.analysis_requested','student_document',${id},${JSON.stringify({consent:true,provider:'manual'})}::jsonb)`; res.status(201).json({ extraction: rows[0], message: 'No OCR provider is configured. Manual review is required; no profile fields were changed.' }); }));

router.patch('/:id/extractions/:extractionId', requireCsrf, asyncRoute(async (req, res) => { const id = requireUuid(req.params.id); const extractionId = requireUuid(req.params.extractionId); const parsed = z.object({ fields: z.record(z.string(), z.string().max(500)), confirm: z.boolean().default(false) }).safeParse(req.body); if (!parsed.success) throw badRequest('Provide corrected extraction fields.'); const rows = await query<any>`UPDATE document_extractions SET fields=${JSON.stringify(parsed.data.fields)}::jsonb,status=${parsed.data.confirm ? 'confirmed' : 'needs_confirmation'},confirmed_at=${parsed.data.confirm ? new Date().toISOString() : null},updated_at=now() WHERE id=${extractionId} AND document_id=${id} AND user_id=${req.user!.id} RETURNING id,provider,status,fields,confidence,uncertainties,provenance,confirmed_at,created_at,updated_at`; if (!rows.length) throw notFound('Extraction not found'); await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},'student_document.extraction_corrected','student_document',${id},${JSON.stringify({extractionId,confirmed:parsed.data.confirm})}::jsonb)`; res.json({ extraction: rows[0] }); }));
router.post('/:id/extractions/:extractionId/revoke', requireCsrf, asyncRoute(async (req, res) => { const id = requireUuid(req.params.id); const extractionId = requireUuid(req.params.extractionId); const rows = await query<any>`UPDATE document_extractions SET status='revoked',confirmed_at=NULL,updated_at=now() WHERE id=${extractionId} AND document_id=${id} AND user_id=${req.user!.id} RETURNING id,status,updated_at`; if (!rows.length) throw notFound('Extraction not found'); await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},'student_document.consent_revoked','student_document',${id},${JSON.stringify({extractionId})}::jsonb)`; res.json({ extraction: rows[0], message: 'Document-analysis consent revoked; this extraction is no longer usable.' }); }));

router.delete('/:id', requireCsrf, asyncRoute(async (req, res) => {
  const id = requireUuid(req.params.id);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const removed = await client.query('DELETE FROM student_documents WHERE id=$1 AND user_id=$2 RETURNING id', [id, req.user!.id]);
    if (!removed.rowCount) throw notFound('Document not found');
    await client.query(
      "INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'student_document.deleted','student_document',$2,'{}'::jsonb)",
      [req.user!.id, id],
    );
    await client.query('COMMIT');
    res.status(204).end();
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}));

export default router;
