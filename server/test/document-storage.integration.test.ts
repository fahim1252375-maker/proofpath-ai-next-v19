import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const app=createApp();const stamp=Date.now();const password='Disposable-storage-test-Password-91';
const owner=request.agent(app),other=request.agent(app);let ownerId='';let otherId='';let ownerCsrf='';let otherCsrf='';let documentId='';
const envNames=['DOCUMENT_OBJECT_STORAGE_ENABLED','S3_ENDPOINT','S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY','S3_REGION'] as const;
const previous=Object.fromEntries(envNames.map(name=>[name,process.env[name]]));

beforeAll(async()=>{
  Object.assign(process.env,{DOCUMENT_OBJECT_STORAGE_ENABLED:'true',S3_ENDPOINT:'https://objects.example.invalid',S3_BUCKET:'proofpath-private',S3_ACCESS_KEY_ID:'synthetic-access-id',S3_SECRET_ACCESS_KEY:'synthetic-secret-value',S3_REGION:'auto'});
  const ownerToken=(await owner.get('/api/auth/csrf')).body.csrfToken as string;
  const a=await owner.post('/api/auth/register').set('x-csrf-token',ownerToken).send({email:`storage-owner-${stamp}@proofpath.invalid`,password,termsAccepted:true});expect(a.status).toBe(201);ownerId=a.body.user.id;
  const otherToken=(await other.get('/api/auth/csrf')).body.csrfToken as string;
  const b=await other.post('/api/auth/register').set('x-csrf-token',otherToken).send({email:`storage-other-${stamp}@proofpath.invalid`,password,termsAccepted:true});expect(b.status).toBe(201);otherId=b.body.user.id;
  ownerCsrf=(await owner.get('/api/auth/csrf')).body.csrfToken as string;otherCsrf=(await other.get('/api/auth/csrf')).body.csrfToken as string;
});
afterAll(async()=>{await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])',[[ownerId,otherId].filter(Boolean)]);for(const name of envNames){const value=previous[name];if(value===undefined)delete process.env[name];else process.env[name]=value;}await closeDatabase();});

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
});
