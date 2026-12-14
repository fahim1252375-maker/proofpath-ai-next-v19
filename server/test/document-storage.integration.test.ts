import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';
import { runDocumentScanWorkerOnce } from '../src/modules/documents/scan-queue.js';
import { readPrivateObject } from '../src/modules/documents/private-object-storage.js';

const app=createApp();const stamp=Date.now();const password='Disposable-storage-test-Password-91';
const owner=request.agent(app),other=request.agent(app);let ownerId='';let otherId='';let ownerCsrf='';let otherCsrf='';let documentId='';
const envNames=['DOCUMENT_OBJECT_STORAGE_ENABLED','DOCUMENT_LOCAL_STORAGE_ENABLED','DOCUMENT_LOCAL_STORAGE_PATH','S3_ENDPOINT','S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY','S3_REGION'] as const;
const previous=Object.fromEntries(envNames.map(name=>[name,process.env[name]]));
let localStoragePath='';

beforeAll(async()=>{
  Object.assign(process.env,{DOCUMENT_OBJECT_STORAGE_ENABLED:'true',S3_ENDPOINT:'https://objects.example.invalid',S3_BUCKET:'proofpath-private',S3_ACCESS_KEY_ID:'synthetic-access-id',S3_SECRET_ACCESS_KEY:'synthetic-secret-value',S3_REGION:'auto'});
  const ownerToken=(await owner.get('/api/auth/csrf')).body.csrfToken as string;
  const a=await owner.post('/api/auth/register').set('x-csrf-token',ownerToken).send({email:`storage-owner-${stamp}@proofpath.invalid`,password,termsAccepted:true});expect(a.status).toBe(201);ownerId=a.body.user.id;
  const otherToken=(await other.get('/api/auth/csrf')).body.csrfToken as string;
  const b=await other.post('/api/auth/register').set('x-csrf-token',otherToken).send({email:`storage-other-${stamp}@proofpath.invalid`,password,termsAccepted:true});expect(b.status).toBe(201);otherId=b.body.user.id;
  ownerCsrf=(await owner.get('/api/auth/csrf')).body.csrfToken as string;otherCsrf=(await other.get('/api/auth/csrf')).body.csrfToken as string;
});
afterAll(async()=>{await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])',[[ownerId,otherId].filter(Boolean)]);if(localStoragePath)await rm(localStoragePath,{recursive:true,force:true});for(const name of envNames){const value=previous[name];if(value===undefined)delete process.env[name];else process.env[name]=value;}await closeDatabase();});

describe('private object storage access',()=>{
  it('creates a randomized signed upload URL and enforces document ownership before download signing',async()=>{
    const content=Buffer.from('synthetic private object fixture');
    const created=await owner.post('/api/documents/storage-upload-intents').set('x-csrf-token',ownerCsrf).send({fileName:'private.txt',category:'other',mimeType:'text/plain',sizeBytes:content.length,sha256:createHash('sha256').update(content).digest('hex')});
    expect(created.status).toBe(201);documentId=created.body.document.id;
    expect(created.body.upload).toMatchObject({method:'PUT',verified:false});
    expect(created.body.upload.headers).toEqual({'content-type':'text/plain'});
    expect(created.body.upload.url).toContain('X-Amz-Signature=');
    expect(created.body.upload.url).not.toContain('synthetic-secret-value');
    expect((await other.get(`/api/documents/${documentId}/download`)).status).toBe(404);
    const download=await owner.get(`/api/documents/${documentId}/download`);
    expect(download.status).toBe(200);expect(download.body).toMatchObject({expiresInSeconds:180,verified:false});
  });

  it('stores local development uploads privately, verifies bytes, scans them, and serves only the owner',async()=>{
    localStoragePath=await mkdtemp(join(tmpdir(),'proofpath-document-storage-'));
    process.env.DOCUMENT_OBJECT_STORAGE_ENABLED='false';
    process.env.DOCUMENT_LOCAL_STORAGE_ENABLED='true';
    process.env.DOCUMENT_LOCAL_STORAGE_PATH=localStoragePath;
    const content=Buffer.from('Synthetic filesystem document fixture');
    const created=await owner.post('/api/documents/storage-upload-intents').set('x-csrf-token',ownerCsrf).send({fileName:'local.txt',category:'other',mimeType:'text/plain',sizeBytes:content.length,sha256:createHash('sha256').update(content).digest('hex')});
    expect(created.status).toBe(201);documentId=created.body.document.id;
    expect(created.body.upload).toMatchObject({method:'POST',encoding:'base64',verified:false});
    expect(created.body.upload.url).toBe(`/api/documents/${documentId}/storage-content`);
    expect((await pool.query('SELECT storage_provider,content FROM student_documents WHERE id=$1',[documentId])).rows[0]).toMatchObject({storage_provider:'filesystem',content:null});
    expect((await other.post(created.body.upload.url).set('x-csrf-token',otherCsrf).send({contentBase64:content.toString('base64')})).status).toBe(404);
    const mismatched=Buffer.from('X'.repeat(content.length));
    expect((await owner.post(created.body.upload.url).set('x-csrf-token',ownerCsrf).send({contentBase64:mismatched.toString('base64')})).status).toBe(422);
    const stored=await owner.post(created.body.upload.url).set('x-csrf-token',ownerCsrf).send({contentBase64:content.toString('base64')});
    expect(stored.status).toBe(201);expect(stored.body).toMatchObject({contentStored:true,sha256:createHash('sha256').update(content).digest('hex')});
    expect((await owner.post(created.body.upload.url).set('x-csrf-token',ownerCsrf).send({contentBase64:content.toString('base64')})).status).toBe(409);
    const completed=await owner.post(`/api/documents/${documentId}/storage-complete`).set('x-csrf-token',ownerCsrf).send({});
    expect(completed.status).toBe(200);expect(completed.body.uploadVerified).toBe(true);
    let scannedText='';
    const scan=await runDocumentScanWorkerOnce(async bytes=>{scannedText=bytes.toString('utf8');return{status:'clean'};});
    expect(scan).toMatchObject({claimed:true,status:'clean'});expect(scannedText).toBe(content.toString('utf8'));
    expect((await other.get(`/api/documents/${documentId}/download`)).status).toBe(404);
    const download=await owner.get(`/api/documents/${documentId}/download`);
    expect(download.status).toBe(200);expect(download.text).toBe(content.toString());
    const objectKey=(await pool.query('SELECT object_key FROM student_documents WHERE id=$1',[documentId])).rows[0].object_key as string;
    expect((await owner.delete(`/api/documents/${documentId}`).set('x-csrf-token',ownerCsrf)).status).toBe(204);
    const deletionJob=(await pool.query('SELECT id,object_key,storage_provider FROM document_object_deletion_jobs WHERE object_key=$1',[objectKey])).rows[0];
    expect(deletionJob).toMatchObject({object_key:objectKey,storage_provider:'filesystem'});

    const infectedBytes=Buffer.from('Synthetic infected filesystem fixture');
    const infectedIntent=await owner.post('/api/documents/storage-upload-intents').set('x-csrf-token',ownerCsrf).send({fileName:'local-test-signature.txt',category:'other',mimeType:'text/plain',sizeBytes:infectedBytes.length,sha256:createHash('sha256').update(infectedBytes).digest('hex')});
    expect(infectedIntent.status).toBe(201);
    const infectedId=infectedIntent.body.document.id as string;
    expect((await owner.post(infectedIntent.body.upload.url).set('x-csrf-token',ownerCsrf).send({contentBase64:infectedBytes.toString('base64')})).status).toBe(201);
    const infectedRow=(await pool.query('SELECT storage_provider,object_key FROM student_documents WHERE id=$1',[infectedId])).rows[0];
    expect(infectedRow.storage_provider).toBe('filesystem');
    expect(await readdir(join(localStoragePath,'private'))).toContain(infectedRow.object_key.slice('private/'.length));
    expect(await readPrivateObject(infectedRow.object_key,{provider:'filesystem'})).toEqual(infectedBytes);
    expect((await owner.post(`/api/documents/${infectedId}/storage-complete`).set('x-csrf-token',ownerCsrf).send({})).status).toBe(200);
    expect(await runDocumentScanWorkerOnce(async()=>({status:'infected',signature:'EICAR-Test-Signature'}))).toMatchObject({claimed:true,status:'infected'});
    expect((await owner.get(`/api/documents/${infectedId}/download`)).status).toBe(423);
  });
});
