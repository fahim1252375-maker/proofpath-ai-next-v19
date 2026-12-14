import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { requireAuth, requireCsrf } from '../../auth.js';
import { pool } from '../../../db/index.js';
import { asyncRoute, badRequest, notFound, query, requireUuid } from '../../lib.js';
import { detectLocalOcr, extractLocalOcr, LocalOcrError } from './local-ocr.js';
import { scanWithClamAv } from './malware-scan.js';
import { enqueueDocumentScan } from './scan-queue.js';
import { createPrivateObjectKey, privateObjectStorageState, readPrivateObject, signPrivateObjectUrl, writeLocalPrivateObject } from './private-object-storage.js';
import { suggestDocumentType } from './classification.js';

const router = Router();
router.use(requireAuth);
router.use((_req,res,next)=>{res.setHeader('cache-control','private, no-store');next();});
const categories = ['passport','national_id','ssc_certificate','hsc_certificate','transcript','bachelors_document','english_test','recommendation_letter','cv','sop','motivation_letter','research_document','financial_document','scholarship_document','admission_letter','visa_document','other'] as const;
const allowedMime = new Set(['application/pdf','image/png','image/jpeg','image/tiff','image/webp','image/bmp','text/plain','application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
const ocrMimeTypes = new Set(['application/pdf','image/png','image/jpeg','image/tiff','image/webp','image/bmp']);
const extractionLimiter=rateLimit({windowMs:15*60_000,limit:5,standardHeaders:true,legacyHeaders:false});
const uploadLimiter=rateLimit({windowMs:15*60_000,limit:20,standardHeaders:true,legacyHeaders:false});
const MAX_EXTRACTED_TEXT=20_000;
let activeExtractions=0;
const safeName = (value: string) => value.replace(/[\\/\0]/g, '_').replace(/[^a-zA-Z0-9._() -]/g, '_').slice(0, 180) || 'document';
const owned = async (id: string, userId: string) => {
  const rows = await query<any>`SELECT id,user_id,file_name,category,mime_type,size_bytes,sha256,expires_at,malware_scan_status,malware_scanned_at,malware_scan_error_code,created_at,updated_at FROM student_documents WHERE id=${id} AND user_id=${userId} AND deleted_at IS NULL`;
  return rows[0];
};
const decode = (value: string) => {
  const raw = value.includes(',') ? value.slice(value.indexOf(',') + 1) : value;
  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(raw)) throw badRequest('The document payload is not valid base64.');
  const content = Buffer.from(raw, 'base64');
  if (!content.length || content.length > 5 * 1024 * 1024) throw badRequest('Documents must be between 1 byte and 5 MB.');
  return content;
};
function contentMatchesMime(content:Buffer,mimeType:string){
  if(mimeType==='application/pdf')return content.subarray(0,5).toString('ascii')==='%PDF-';
  if(mimeType==='image/png')return content.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if(mimeType==='image/jpeg')return content[0]===0xff&&content[1]===0xd8&&content.at(-2)===0xff&&content.at(-1)===0xd9;
  if(mimeType==='image/tiff')return content.subarray(0,4).equals(Buffer.from([0x49,0x49,0x2a,0x00]))||content.subarray(0,4).equals(Buffer.from([0x4d,0x4d,0x00,0x2a]));
  if(mimeType==='image/webp')return content.subarray(0,4).toString('ascii')==='RIFF'&&content.subarray(8,12).toString('ascii')==='WEBP';
  if(mimeType==='image/bmp')return content.subarray(0,2).toString('ascii')==='BM';
  if(mimeType==='text/plain')return !content.includes(0)&&isUtf8(content);
  if(mimeType==='application/vnd.openxmlformats-officedocument.wordprocessingml.document')return content.subarray(0,4).equals(Buffer.from([0x50,0x4b,0x03,0x04]));
  return false;
}
function isUtf8(content:Buffer){try{new TextDecoder('utf-8',{fatal:true}).decode(content);return true;}catch{return false;}}
function uncertaintyForOcrError(error:unknown){
  const code=error instanceof LocalOcrError?error.code:'OCR_FAILED';
  if(code==='OCR_ENGINE_UNAVAILABLE')return 'Local Tesseract is not installed in this runtime. Manual review is required.';
  if(code==='OCR_PDF_CONVERTER_UNAVAILABLE')return 'The local PDF converter is not installed in this runtime. Manual review is required.';
  if(code==='OCR_LANGUAGE_UNAVAILABLE')return 'The requested OCR language data is unavailable. Manual review is required.';
  if(code==='OCR_TIMEOUT')return 'Local OCR timed out. Manual review is required.';
  return 'Local OCR could not extract text. Manual review is required.';
}
const metadata = (row: any) => ({ id: row.id, file_name: row.file_name, category: row.category, mime_type: row.mime_type, size_bytes: row.size_bytes, sha256: row.sha256, expires_at: row.expires_at, malware_scan_status: row.malware_scan_status ?? 'not_scanned', malware_scanned_at: row.malware_scanned_at ?? null, malware_scan_error_code: row.malware_scan_error_code ?? null, created_at: row.created_at, updated_at: row.updated_at });

router.get('/', asyncRoute(async (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : null;
  const search = typeof req.query.q === 'string' ? `%${req.query.q}%` : null;
  const rows = await query<any>`SELECT d.id,d.file_name,d.category,d.mime_type,d.size_bytes,d.sha256,d.expires_at,d.malware_scan_status,d.malware_scanned_at,d.malware_scan_error_code,d.created_at,d.updated_at,
    (SELECT jsonb_build_object('id',e.id,'provider',e.provider,'status',e.status,'fields',e.fields,'confidence',e.confidence,'uncertainties',e.uncertainties,'provenance',e.provenance,'confirmed_at',e.confirmed_at,'created_at',e.created_at,'updated_at',e.updated_at)
       FROM document_extractions e WHERE e.document_id=d.id AND e.user_id=d.user_id ORDER BY e.created_at DESC,e.id DESC LIMIT 1) AS latest_extraction
    FROM student_documents d WHERE d.user_id=${req.user!.id} AND d.deleted_at IS NULL AND (${category == null} OR d.category=${category ?? ''}) AND (${search == null} OR d.file_name ILIKE ${search ?? ''}) ORDER BY d.created_at DESC`;
  const usage = await query<any>`SELECT coalesce(sum(size_bytes),0)::int AS bytes,count(*)::int AS files FROM student_documents WHERE user_id=${req.user!.id} AND deleted_at IS NULL`;
  res.json({ documents: rows, usage: usage[0] ?? { bytes: 0, files: 0 }, categories });
}));

router.post('/', uploadLimiter, requireCsrf, asyncRoute(async (req, res) => {
  const parsed = z.object({ fileName: z.string().trim().min(1).max(180), category: z.enum(categories), mimeType: z.string().trim().max(160), contentBase64: z.string().min(4).max(7_000_000), expiresAt: z.string().date().nullable().optional() }).safeParse(req.body);
  if (!parsed.success) throw badRequest('Provide a file name, supported category, MIME type and file content.');
  if (!allowedMime.has(parsed.data.mimeType)) throw badRequest('This file type is not supported. Use PDF, PNG, JPEG, DOCX or plain text.');
  const content = decode(parsed.data.contentBase64);
  if(!contentMatchesMime(content,parsed.data.mimeType))throw badRequest('The file contents do not match the selected document type.');
  const digest = createHash('sha256').update(content).digest('hex');
  const rows = await query<any>`INSERT INTO student_documents(user_id,file_name,category,mime_type,size_bytes,sha256,content,expires_at) VALUES(${req.user!.id},${safeName(parsed.data.fileName)},${parsed.data.category},${parsed.data.mimeType},${content.length},${digest},${content},${parsed.data.expiresAt ?? null}) RETURNING id,file_name,category,mime_type,size_bytes,sha256,expires_at,malware_scan_status,malware_scanned_at,malware_scan_error_code,created_at,updated_at`;
  const scanJob=await enqueueDocumentScan(rows[0].id,req.user!.id,digest);
  await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},'student_document.uploaded','student_document',${rows[0].id},${JSON.stringify({category: parsed.data.category, mimeType: parsed.data.mimeType, sizeBytes: content.length})}::jsonb)`;
  res.status(201).json({ document: rows[0], malwareScan: { status: 'queued', jobId: scanJob?.id ?? null, verified: false } });
}));

router.post('/storage-upload-intents',uploadLimiter,requireCsrf,asyncRoute(async(req,res)=>{
  const state=privateObjectStorageState();
  if(!state.configured)return res.status(503).json({error:{code:'OBJECT_STORAGE_UNAVAILABLE',message:'Private object storage is not configured.',missing:state.missing}});
  const parsed=z.object({fileName:z.string().trim().min(1).max(180),category:z.enum(categories),mimeType:z.string().trim().max(160),sizeBytes:z.number().int().min(1).max(5*1024*1024),sha256:z.string().regex(/^[a-f0-9]{64}$/i),expiresAt:z.string().date().nullable().optional()}).strict().safeParse(req.body);
  if(!parsed.success||!allowedMime.has(parsed.data.mimeType))throw badRequest('Provide a supported file name, category, MIME type, size and SHA-256.');
  const key=createPrivateObjectKey();
  const provider=state.provider==='s3-compatible'?'s3':'filesystem';
  const signed=provider==='s3'?signPrivateObjectUrl('PUT',key,{contentType:parsed.data.mimeType,expiresSeconds:300}):null;
  const rows=await query<any>`INSERT INTO student_documents(user_id,file_name,category,mime_type,size_bytes,sha256,content,storage_provider,object_key,expires_at)
    VALUES(${req.user!.id},${safeName(parsed.data.fileName)},${parsed.data.category},${parsed.data.mimeType},${parsed.data.sizeBytes},${parsed.data.sha256.toLowerCase()},NULL,${provider},${key},${parsed.data.expiresAt??null})
    RETURNING id,file_name,category,mime_type,size_bytes,sha256,expires_at,malware_scan_status,created_at,updated_at`;
  await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},'student_document.storage_upload_started','student_document',${rows[0].id},${JSON.stringify({storageProvider:provider,sizeBytes:parsed.data.sizeBytes,mimeType:parsed.data.mimeType})}::jsonb)`;
  const upload=signed
    ?{url:signed.url,method:signed.method,headers:signed.headers,expiresAt:signed.expiresAt,verified:false}
    :{url:`/api/documents/${rows[0].id}/storage-content`,method:'POST',headers:{'content-type':'application/json'},expiresAt:null,verified:false,encoding:'base64'};
  res.status(201).json({document:rows[0],upload,completionRequired:true});
}));

router.post('/:id/storage-content',uploadLimiter,requireCsrf,asyncRoute(async(req,res)=>{
  const id=requireUuid(req.params.id);
  const parsed=z.object({contentBase64:z.string().min(4).max(7_000_000)}).strict().safeParse(req.body);
  if(!parsed.success)throw badRequest('Provide the document content as base64.');
  const rows=await query<any>`SELECT id,mime_type,size_bytes,sha256,object_key FROM student_documents WHERE id=${id} AND user_id=${req.user!.id} AND storage_provider='filesystem' AND deleted_at IS NULL AND created_at>now()-interval '30 minutes'`;
  if(!rows.length)throw notFound('Local storage upload intent not found.');
  const content=decode(parsed.data.contentBase64);
  const digest=createHash('sha256').update(content).digest('hex');
  if(content.length!==rows[0].size_bytes||digest!==rows[0].sha256||!contentMatchesMime(content,rows[0].mime_type))return res.status(422).json({error:{code:'OBJECT_UPLOAD_VALIDATION_FAILED',message:'Uploaded content size, checksum or file signature does not match its declared metadata.'}});
  try{await writeLocalPrivateObject(rows[0].object_key,content);}
  catch(error){if((error as {code?:string})?.code==='OBJECT_STORAGE_OBJECT_EXISTS')return res.status(409).json({error:{code:'OBJECT_UPLOAD_ALREADY_EXISTS',message:'This upload intent already has content.'}});throw error;}
  await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},'student_document.local_storage_uploaded','student_document',${id},${JSON.stringify({storageProvider:'filesystem',sizeBytes:content.length,sha256:digest})}::jsonb)`;
  res.status(201).json({documentId:id,contentStored:true,sha256:digest,malwareScan:{status:'pending',verified:false}});
}));

router.post('/:id/storage-complete',requireCsrf,asyncRoute(async(req,res)=>{
  const id=requireUuid(req.params.id);
  const rows=await query<any>`SELECT id,user_id,mime_type,size_bytes,sha256,object_key,storage_provider FROM student_documents WHERE id=${id} AND user_id=${req.user!.id} AND storage_provider IN ('s3','filesystem') AND deleted_at IS NULL AND created_at>now()-interval '30 minutes'`;
  if(!rows.length)throw notFound('Document upload intent not found.');
  const content=await readPrivateObject(rows[0].object_key,{provider:rows[0].storage_provider});
  const digest=createHash('sha256').update(content).digest('hex');
  if(content.length!==rows[0].size_bytes||digest!==rows[0].sha256||!contentMatchesMime(content,rows[0].mime_type))return res.status(422).json({error:{code:'OBJECT_UPLOAD_VALIDATION_FAILED',message:'Uploaded object size, checksum or content signature does not match its declared metadata.'}});
  const scanJob=await enqueueDocumentScan(id,req.user!.id,digest);
  await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},'student_document.storage_upload_completed','student_document',${id},${JSON.stringify({storageProvider:rows[0].storage_provider,sizeBytes:content.length,sha256:digest})}::jsonb)`;
  res.status(200).json({documentId:id,uploadVerified:true,sha256:digest,malwareScan:{status:'queued',jobId:scanJob?.id??null,verified:false}});
}));

router.get('/:id', asyncRoute(async (req, res) => { const id = requireUuid(req.params.id); const document = await owned(id, req.user!.id); if (!document) throw notFound('Document not found'); const extractions = await query`SELECT id,provider,status,fields,confidence,uncertainties,provenance,confirmed_at,created_at,updated_at FROM document_extractions WHERE document_id=${id} AND user_id=${req.user!.id} ORDER BY created_at DESC`; const versions = await query`SELECT id,file_name,mime_type,size_bytes,sha256,created_at FROM student_document_versions WHERE document_id=${id} AND user_id=${req.user!.id} ORDER BY created_at DESC`; res.json({ document, extractions, versions }); }));

router.get('/:id/download',asyncRoute(async(req,res)=>{
  const id=requireUuid(req.params.id);
  const rows=await query<any>`SELECT file_name,mime_type,content,storage_provider,object_key,malware_scan_status FROM student_documents WHERE id=${id} AND user_id=${req.user!.id} AND deleted_at IS NULL`;
  if(!rows.length)throw notFound('Document not found');
  const document=rows[0];
  if(document.malware_scan_status==='infected')return res.status(423).json({error:{code:'DOCUMENT_QUARANTINED',message:'This document was flagged by the configured malware scanner and cannot be downloaded.'}});
  await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},'student_document.downloaded','student_document',${id},'{}'::jsonb)`;
  res.setHeader('Cache-Control','private, no-store');
  if(document.storage_provider==='s3'){
    const state=privateObjectStorageState();
    if(!state.configured||state.provider!=='s3-compatible')return res.status(503).json({error:{code:'OBJECT_STORAGE_UNAVAILABLE',message:'S3-compatible private object storage is not configured.'}});
    const signed=signPrivateObjectUrl('GET',document.object_key,{expiresSeconds:180});
    return res.json({downloadUrl:signed.url,expiresAt:signed.expiresAt,expiresInSeconds:180,verified:false});
  }
  const content=document.storage_provider==='filesystem'
    ?await readPrivateObject(document.object_key,{provider:'filesystem'})
    :Buffer.from(document.content);
  res.setHeader('Content-Type',document.mime_type);
  res.setHeader('Content-Disposition',`attachment; filename="${safeName(document.file_name)}"`);
  res.send(content);
}));

router.post('/:id/scan', requireCsrf, asyncRoute(async (req, res) => {
  const id=requireUuid(req.params.id);
  const document=await query<any>`SELECT id,content,sha256,malware_scan_status FROM student_documents WHERE id=${id} AND user_id=${req.user!.id} AND deleted_at IS NULL`;
  if(!document.length)throw notFound('Document not found');
  const content=Buffer.from(document[0].content);
  if(createHash('sha256').update(content).digest('hex')!==document[0].sha256)throw badRequest('The stored document failed its integrity check.');
  const result=await scanWithClamAv(content);
  if(result.status==='not_configured')return res.status(503).json({scan:{status:'not_configured',scannedAt:null,errorCode:null},message:'Malware scanning is not configured in this runtime. No scan result is available.'});
  const scannedAt=new Date().toISOString();
  const errorCode=result.status==='error'?result.code:null;
  await query`UPDATE student_documents SET malware_scan_status=${result.status},malware_scanned_at=${scannedAt},malware_scan_error_code=${errorCode},updated_at=now() WHERE id=${id} AND user_id=${req.user!.id} AND deleted_at IS NULL`;
  await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},${result.status==='error'?'student_document.malware_scan_failed':'student_document.malware_scanned'},'student_document',${id},${JSON.stringify({status:result.status,scanner:'clamav',errorCode})}::jsonb)`;
  const status=result.status==='infected'?'infected':result.status;
  res.status(result.status==='error'?503:200).json({scan:{status,scannedAt,errorCode},message:result.status==='clean'?'The configured scanner reported no malware.':result.status==='infected'?'The configured scanner flagged this file; downloads are blocked.':'The configured scanner could not complete the scan.'});
}));

router.post('/:id/versions', uploadLimiter, requireCsrf, asyncRoute(async (req, res) => {
  const id=requireUuid(req.params.id);const document=await owned(id,req.user!.id);if(!document)throw notFound('Document not found');
  const parsed=z.object({fileName:z.string().trim().min(1).max(180),mimeType:z.string().trim().max(160),contentBase64:z.string().min(4).max(7_000_000),expiresAt:z.string().date().nullable().optional()}).safeParse(req.body);
  if(!parsed.success||!allowedMime.has(parsed.data.mimeType))throw badRequest('Provide a supported version file.');
  const content=decode(parsed.data.contentBase64);if(!contentMatchesMime(content,parsed.data.mimeType))throw badRequest('The file contents do not match the selected document type.');
  const digest=createHash('sha256').update(content).digest('hex');
  await query`INSERT INTO student_document_versions(document_id,user_id,file_name,mime_type,size_bytes,sha256,content,storage_provider,object_key) SELECT id,user_id,file_name,mime_type,size_bytes,sha256,content,storage_provider,object_key FROM student_documents WHERE id=${id}`;
  const rows=await query<any>`UPDATE student_documents SET file_name=${safeName(parsed.data.fileName)},mime_type=${parsed.data.mimeType},size_bytes=${content.length},sha256=${digest},content=${content},storage_provider='postgres',object_key=NULL,expires_at=${parsed.data.expiresAt??null},malware_scan_status='not_scanned',malware_scanned_at=NULL,malware_scan_error_code=NULL,updated_at=now() WHERE id=${id} AND user_id=${req.user!.id} RETURNING id,file_name,category,mime_type,size_bytes,sha256,expires_at,malware_scan_status,malware_scanned_at,malware_scan_error_code,created_at,updated_at`;
  const scanJob=await enqueueDocumentScan(id,req.user!.id,digest);
  res.status(201).json({document:rows[0],malwareScan:{status:'queued',jobId:scanJob?.id??null,verified:false}});
}));

router.post('/:id/extractions', extractionLimiter, requireCsrf, asyncRoute(async (req, res) => {
  const id=requireUuid(req.params.id);
  const parsed=z.object({consent:z.literal(true)}).strict().safeParse(req.body);
  if(!parsed.success)throw badRequest('Explicit consent is required before document analysis.');
  if(activeExtractions>=2)return res.status(503).json({error:{code:'DOCUMENT_ANALYSIS_BUSY',message:'Document analysis is busy. Please retry shortly.'}});
  const documents=await query<any>`SELECT id,file_name,mime_type,size_bytes,sha256,content,malware_scan_status FROM student_documents WHERE id=${id} AND user_id=${req.user!.id} AND deleted_at IS NULL`;
  const document=documents[0];if(!document)throw notFound('Document not found');
  if(document.malware_scan_status==='infected')return res.status(423).json({error:{code:'DOCUMENT_QUARANTINED',message:'This document was flagged by the configured malware scanner and cannot be analyzed.'}});
  const content=Buffer.from(document.content);if(createHash('sha256').update(content).digest('hex')!==document.sha256)throw badRequest('The stored document failed its integrity check.');
  activeExtractions++;
  try{
    let provider='manual';let status='manual_required';let fields:Record<string,string>={};let confidence:number|null=null;let uncertainties=['No supported local extraction was available. Review the document manually.'];let provenance:Record<string,unknown>={sourceDocumentId:id,sourceSha256:document.sha256,method:'manual'};
    if(ocrMimeTypes.has(document.mime_type)){
      const engine=await detectLocalOcr();
      if(engine.available){
        try{
          const result=await extractLocalOcr(content,document.mime_type);
          provider=result.provider;confidence=result.confidence;
          if(result.text){status='needs_confirmation';fields={document_text:result.text.slice(0,MAX_EXTRACTED_TEXT)};uncertainties=['OCR may misread names, numbers, dates, diacritics, or layout. Review against the original before use.',...(result.pdfPageLimit?['PDF extraction covers at most the first five pages; check remaining pages manually.']:[]),...(result.text.length>MAX_EXTRACTED_TEXT?['Extracted text was truncated to 20,000 characters.']:[])];}
          else uncertainties=['Local OCR found no readable text. Review the original document manually.'];
          provenance={sourceDocumentId:id,sourceSha256:document.sha256,method:'local_tesseract',language:result.language,pages:result.pages,pdfPageLimit:result.pdfPageLimit,source:result.source,temporaryFilesRemoved:true,confirmed:false,documentTypeSuggestion:suggestDocumentType(result.text)};
        }catch(error){uncertainties=[uncertaintyForOcrError(error)];provenance={sourceDocumentId:id,sourceSha256:document.sha256,method:'local_tesseract_unavailable',errorCode:error instanceof LocalOcrError?error.code:'OCR_FAILED'};}
      }else uncertainties=['Tesseract is not installed in this runtime. Manual review is required.'];
    }
    const rows=await query<any>`INSERT INTO document_extractions(document_id,user_id,provider,status,fields,confidence,uncertainties,provenance) VALUES(${id},${req.user!.id},${provider},${status},${JSON.stringify(fields)}::jsonb,${confidence},${JSON.stringify(uncertainties)}::jsonb,${JSON.stringify(provenance)}::jsonb) RETURNING id,provider,status,fields,confidence,uncertainties,provenance,confirmed_at,created_at,updated_at`;
    await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},'student_document.analysis_requested','student_document',${id},${JSON.stringify({consent:true,provider,status,sourceSha256:document.sha256})}::jsonb)`;
    const message=provider==='tesseract'&&status==='needs_confirmation'?'Local OCR text is ready for your review. It has not changed your profile.':'No readable OCR text was saved. Manual review is required; no profile fields were changed.';
    res.status(201).json({extraction:rows[0],message});
  }finally{activeExtractions=Math.max(0,activeExtractions-1);}
}));

router.patch('/:id/extractions/:extractionId', requireCsrf, asyncRoute(async (req, res) => {
  const id=requireUuid(req.params.id),extractionId=requireUuid(req.params.extractionId);
  const parsed=z.object({fields:z.record(z.string(),z.string().max(MAX_EXTRACTED_TEXT)),confirm:z.boolean().default(false)}).safeParse(req.body);
  if(!parsed.success)throw badRequest('Provide corrected extraction fields.');
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const previous=await client.query('SELECT fields,status,extraction_version FROM document_extractions e WHERE id=$1 AND document_id=$2 AND user_id=$3 AND status<>\'revoked\' AND EXISTS(SELECT 1 FROM student_documents d WHERE d.id=$2 AND d.user_id=$3 AND d.deleted_at IS NULL) FOR UPDATE',[extractionId,id,req.user!.id]);
    if(!previous.rowCount)throw notFound('Extraction not found');
    const oldFields=previous.rows[0].fields??{};
    if(Object.keys(oldFields).length){const serialized=JSON.stringify(oldFields);const hash=createHash('sha256').update(serialized).digest('hex');await client.query('INSERT INTO document_extraction_revisions(extraction_id,user_id,revision_number,fields,fields_sha256,review_status) VALUES($1,$2,$3,$4::jsonb,$5,$6)',[extractionId,req.user!.id,previous.rows[0].extraction_version,serialized,hash,previous.rows[0].status]);}
    const updated=await client.query(`UPDATE document_extractions SET fields=$1::jsonb,status=$2,confirmed_at=$3,extraction_version=extraction_version+1,updated_at=now()
      WHERE id=$4 AND document_id=$5 AND user_id=$6 RETURNING id,provider,status,fields,confidence,uncertainties,provenance,confirmed_at,extraction_version,created_at,updated_at`,[JSON.stringify(parsed.data.fields),parsed.data.confirm?'confirmed':'needs_confirmation',parsed.data.confirm?new Date().toISOString():null,extractionId,id,req.user!.id]);
    await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'student_document.extraction_corrected','student_document',$2,$3::jsonb)",[req.user!.id,id,JSON.stringify({extractionId,confirmed:parsed.data.confirm,version:updated.rows[0].extraction_version})]);
    await client.query('COMMIT');
    res.json({extraction:updated.rows[0],message:parsed.data.confirm?'You marked the OCR text reviewed. Document authenticity was not independently verified and no profile was changed.':'Corrected text saved as unverified; please review it before relying on it.'});
  }catch(error){await client.query('ROLLBACK').catch(()=>undefined);throw error;}finally{client.release();}
}));
router.post('/:id/extractions/:extractionId/revoke', requireCsrf, asyncRoute(async (req, res) => {
  const id=requireUuid(req.params.id),extractionId=requireUuid(req.params.extractionId);
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const rows=await client.query(`UPDATE document_extractions SET status='revoked',fields='{}'::jsonb,confidence=NULL,provenance=provenance||jsonb_build_object('revoked',true,'revokedAt',now()),confirmed_at=NULL,updated_at=now()
      WHERE id=$1 AND document_id=$2 AND user_id=$3 AND EXISTS(SELECT 1 FROM student_documents d WHERE d.id=$2 AND d.user_id=$3 AND d.deleted_at IS NULL) RETURNING id,status,updated_at`,[extractionId,id,req.user!.id]);
    if(!rows.rowCount)throw notFound('Extraction not found');
    await client.query('DELETE FROM document_extraction_revisions WHERE extraction_id=$1 AND user_id=$2',[extractionId,req.user!.id]);
    await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'student_document.consent_revoked','student_document',$2,$3::jsonb)",[req.user!.id,id,JSON.stringify({extractionId,derivedTextErased:true,revisionHistoryErased:true})]);
    await client.query('COMMIT');
    res.json({extraction:rows.rows[0],message:'Document-analysis consent revoked; derived text, confidence and correction history were erased.'});
  }catch(error){await client.query('ROLLBACK').catch(()=>undefined);throw error;}finally{client.release();}
}));

router.delete('/:id', requireCsrf, asyncRoute(async (req, res) => {
  const id = requireUuid(req.params.id);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const removed = await client.query('DELETE FROM student_documents WHERE id=$1 AND user_id=$2 RETURNING id,storage_provider,object_key', [id, req.user!.id]);
    if (!removed.rowCount) throw notFound('Document not found');
    if(['s3','filesystem'].includes(removed.rows[0].storage_provider)&&removed.rows[0].object_key)await client.query("INSERT INTO document_object_deletion_jobs(user_id,object_key,storage_provider) VALUES($1,$2,$3) ON CONFLICT(object_key) DO NOTHING",[req.user!.id,removed.rows[0].object_key,removed.rows[0].storage_provider]);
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
