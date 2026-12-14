import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';
import { runDocumentScanWorkerOnce } from '../src/modules/documents/scan-queue.js';

const app=createApp();
const stamp=Date.now();
const email=`scan-queue-${stamp}@proofpath.invalid`;
const password='Disposable-scan-queue-test-Password-82';
const agent=request.agent(app);
let userId='';let csrf='';

beforeAll(async()=>{
  const token=(await agent.get('/api/auth/csrf')).body.csrfToken as string;
  const registered=await agent.post('/api/auth/register').set('x-csrf-token',token).send({email,password,termsAccepted:true});
  expect(registered.status).toBe(201);
  userId=registered.body.user.id;
  csrf=(await agent.get('/api/auth/csrf')).body.csrfToken as string;
});

afterAll(async()=>{
  await pool.query('DELETE FROM users WHERE id=$1',[userId]);
  await closeDatabase();
});

describe('durable document scan queue',()=>{
  it('queues uploads, claims once, and records clean only after scanner confirmation',async()=>{
    const uploaded=await agent.post('/api/documents').set('x-csrf-token',csrf).send({fileName:'queue.txt',category:'other',mimeType:'text/plain',contentBase64:Buffer.from('synthetic scan queue fixture').toString('base64')});
    expect(uploaded.status).toBe(201);
    expect(uploaded.body.malwareScan).toMatchObject({status:'queued',verified:false});
    const first=await runDocumentScanWorkerOnce(async()=>({status:'clean'}));
    expect(first).toMatchObject({claimed:true,status:'clean',attempt:1});
    const id=uploaded.body.document.id as string;
    const result=await pool.query('SELECT status,attempt_count,scanner,completed_at FROM document_scan_jobs WHERE document_id=$1',[id]);
    expect(result.rows[0]).toMatchObject({status:'clean',attempt_count:1,scanner:'clamav'});
    expect(result.rows[0].completed_at).toBeTruthy();
    expect((await pool.query('SELECT malware_scan_status FROM student_documents WHERE id=$1',[id])).rows[0].malware_scan_status).toBe('clean');
    expect(await runDocumentScanWorkerOnce(async()=>({status:'clean'}))).toEqual({claimed:false});
  });

  it('keeps the document unscanned when the scanner is not configured or fails',async()=>{
    const uploaded=await agent.post('/api/documents').set('x-csrf-token',csrf).send({fileName:'retry.txt',category:'other',mimeType:'text/plain',contentBase64:Buffer.from('synthetic retry fixture').toString('base64')});
    expect(uploaded.status).toBe(201);
    const first=await runDocumentScanWorkerOnce(async()=>({status:'error',code:'SCANNER_UNAVAILABLE'}));
    expect(first).toMatchObject({claimed:true,status:'error',attempt:1});
    const id=uploaded.body.document.id as string;
    const state=(await pool.query('SELECT status,attempt_count,error_code FROM document_scan_jobs WHERE document_id=$1',[id])).rows[0];
    expect(state).toMatchObject({status:'error',attempt_count:1,error_code:'SCANNER_UNAVAILABLE'});
    expect((await pool.query('SELECT malware_scan_status FROM student_documents WHERE id=$1',[id])).rows[0].malware_scan_status).toBe('not_scanned');
  });

  it('records an unavailable scanner without claiming a clean result',async()=>{
    const uploaded=await agent.post('/api/documents').set('x-csrf-token',csrf).send({fileName:'offline.txt',category:'other',mimeType:'text/plain',contentBase64:Buffer.from('synthetic unavailable fixture').toString('base64')});
    expect(uploaded.status).toBe(201);
    const result=await runDocumentScanWorkerOnce(async()=>({status:'not_configured'}));
    expect(result).toMatchObject({claimed:true,status:'not_configured'});
    const id=uploaded.body.document.id as string;
    expect((await pool.query('SELECT status FROM document_scan_jobs WHERE document_id=$1',[id])).rows[0].status).toBe('not_configured');
    expect((await pool.query('SELECT malware_scan_status FROM student_documents WHERE id=$1',[id])).rows[0].malware_scan_status).toBe('not_scanned');
  });

  it.skipIf(process.env.CLAMAV_LIVE_TEST!=='1')('uses the real local ClamAV service and blocks an infected document',async()=>{
    const clean=await agent.post('/api/documents').set('x-csrf-token',csrf).send({fileName:'clamav-clean.txt',category:'other',mimeType:'text/plain',contentBase64:Buffer.from('harmless local ClamAV queue integration fixture').toString('base64')});
    expect(clean.status).toBe(201);
    const cleanRun=await runDocumentScanWorkerOnce();
    expect(cleanRun).toMatchObject({claimed:true,status:'clean',attempt:1});

    const eicar=['X5O!P%@AP[4\\PZX54(P^)7CC)7}','$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!','$H+H*'].join('');
    const infected=await agent.post('/api/documents').set('x-csrf-token',csrf).send({fileName:'clamav-test-signature.txt',category:'other',mimeType:'text/plain',contentBase64:Buffer.from(eicar,'ascii').toString('base64')});
    expect(infected.status).toBe(201);
    const infectedRun=await runDocumentScanWorkerOnce();
    expect(infectedRun).toMatchObject({claimed:true,status:'infected',attempt:1});
    const id=infected.body.document.id as string;
    expect((await pool.query('SELECT status FROM document_scan_jobs WHERE document_id=$1',[id])).rows[0].status).toBe('infected');
    expect((await pool.query('SELECT malware_scan_status FROM student_documents WHERE id=$1',[id])).rows[0].malware_scan_status).toBe('infected');
    expect((await agent.get(`/api/documents/${id}/download`)).status).toBe(423);
  });
});
