import { mkdtemp, mkdir, rm, symlink, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createPrivateObjectKey, deletePrivateObject, privateObjectStorageState, readPrivateObject, signPrivateObjectUrl, writeLocalPrivateObject } from '../src/modules/documents/private-object-storage.js';

const env={
  DOCUMENT_OBJECT_STORAGE_ENABLED:'true',S3_ENDPOINT:'https://objects.example.invalid',S3_BUCKET:'proofpath-private',
  S3_ACCESS_KEY_ID:'synthetic-access-id',S3_SECRET_ACCESS_KEY:'synthetic-secret-value',S3_REGION:'auto',
} as NodeJS.ProcessEnv;
let localRoot='';const localRoots:string[]=[];
async function localEnv(){
  localRoot=await mkdtemp(join(tmpdir(),'proofpath-private-objects-'));
  localRoots.push(localRoot);
  return{NODE_ENV:'test',DOCUMENT_LOCAL_STORAGE_ENABLED:'true',DOCUMENT_LOCAL_STORAGE_PATH:localRoot} as NodeJS.ProcessEnv;
}
afterAll(async()=>{await Promise.all(localRoots.map(root=>rm(root,{recursive:true,force:true})));});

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

  it('stores local development objects in owner-only files and supports bounded read and idempotent delete',async()=>{
    const local=await localEnv();const content=Buffer.from('synthetic private file content');const key=createPrivateObjectKey();
    expect(privateObjectStorageState(local)).toMatchObject({configured:true,provider:'local-filesystem'});
    await writeLocalPrivateObject(key,content,{env:local});
    expect(await readPrivateObject(key,{env:local,provider:'filesystem'})).toEqual(content);
    const objectStat=await stat(join(localRoot,'private',key.slice('private/'.length)));
    expect(objectStat.mode&0o777).toBe(0o600);
    expect((await stat(join(localRoot,'private'))).mode&0o077).toBe(0);
    await expect(writeLocalPrivateObject(key,content,{env:local})).rejects.toMatchObject({code:'OBJECT_STORAGE_OBJECT_EXISTS'});
    await expect(readPrivateObject(key,{env:local,provider:'filesystem',maxBytes:4})).rejects.toMatchObject({code:'OBJECT_STORAGE_OBJECT_TOO_LARGE'});
    await deletePrivateObject(key,{env:local,provider:'filesystem'});
    await deletePrivateObject(key,{env:local,provider:'filesystem'});
    await expect(readPrivateObject(key,{env:local,provider:'filesystem'})).rejects.toMatchObject({code:'OBJECT_STORAGE_READ_FAILED'});
  });

  it('rejects production activation, relative roots, symlinked private directories and unsafe keys',async()=>{
    const local=await localEnv();
    expect(privateObjectStorageState({...local,NODE_ENV:'production'} as NodeJS.ProcessEnv).configured).toBe(false);
    expect(privateObjectStorageState({...local,NODE_ENV:'staging'} as NodeJS.ProcessEnv).configured).toBe(false);
    expect(privateObjectStorageState({...local,DOCUMENT_LOCAL_STORAGE_PATH:'relative/path'} as NodeJS.ProcessEnv).configured).toBe(false);
    await mkdir(join(localRoot,'outside'));
    await symlink(join(localRoot,'outside'),join(localRoot,'private'));
    await expect(writeLocalPrivateObject(createPrivateObjectKey(),Buffer.from('no'),{env:local})).rejects.toMatchObject({code:'OBJECT_STORAGE_LOCAL_PATH_INVALID'});
    await expect(readPrivateObject('../outside',{env:local,provider:'filesystem'})).rejects.toMatchObject({code:'OBJECT_STORAGE_INVALID_KEY'});
  });
});
