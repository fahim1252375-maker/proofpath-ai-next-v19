import { describe, expect, it } from 'vitest';
import { createPrivateObjectKey, privateObjectStorageState, signPrivateObjectUrl } from '../src/modules/documents/private-object-storage.js';

const env={
  DOCUMENT_OBJECT_STORAGE_ENABLED:'true',S3_ENDPOINT:'https://objects.example.invalid',S3_BUCKET:'proofpath-private',
  S3_ACCESS_KEY_ID:'synthetic-access-id',S3_SECRET_ACCESS_KEY:'synthetic-secret-value',S3_REGION:'auto',
} as NodeJS.ProcessEnv;

describe('private S3-compatible object storage signing',()=>{
  it('creates short-lived private PUT and GET requests without exposing credentials in URLs',()=>{
    const key=createPrivateObjectKey();
    expect(key).toMatch(/^private\/[a-f0-9-]{36}$/);
    const put=signPrivateObjectUrl('PUT',key,{env,contentType:'application/pdf',expiresSeconds:300,now:new Date('2026-12-13T12:00:00.000Z')});
    const get=signPrivateObjectUrl('GET',key,{env,expiresSeconds:180,now:new Date('2026-12-13T12:00:00.000Z')});
    expect(put.method).toBe('PUT');expect(put.headers).toEqual({'content-type':'application/pdf'});
    expect(put.url).toContain('/proofpath-private/private/');expect(put.url).toContain('X-Amz-Expires=300');
    expect(get.url).toContain('X-Amz-Expires=180');
    expect(put.url).not.toContain('synthetic-secret-value');expect(new URL(put.url).searchParams.get('X-Amz-Credential')).toContain('synthetic-access-id');
    expect(new URL(put.url).searchParams.get('X-Amz-Signature')).toMatch(/^[a-f0-9]{64}$/);
  });

  it('keeps storage disabled when any required configuration is absent and rejects arbitrary keys',()=>{
    expect(privateObjectStorageState({} as NodeJS.ProcessEnv).configured).toBe(false);
    expect(()=>signPrivateObjectUrl('GET','user-provided/path',{env})).toThrow();
  });
});
