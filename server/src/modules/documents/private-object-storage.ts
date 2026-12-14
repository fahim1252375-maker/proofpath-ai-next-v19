import { createHash, createHmac, randomUUID } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import { lstat, mkdir, open, realpath, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join, parse, resolve } from 'node:path';

export type PrivateObjectProvider='s3'|'filesystem';
export type ObjectStorageState={configured:boolean;provider:'s3-compatible'|'local-filesystem'|'none';missing:string[];activation:'disabled'|'configured';message:string};
type Method='GET'|'PUT'|'DELETE';
type StorageEnv=NodeJS.ProcessEnv;
const encode=(value:string)=>encodeURIComponent(value).replace(/[!'()*]/g,char=>`%${char.charCodeAt(0).toString(16).toUpperCase()}`);
const hmac=(key:string|Buffer,value:string)=>createHmac('sha256',key).update(value).digest();
function required(env:StorageEnv,key:string){return env[key]?.trim()??'';}
const storageError=(message:string,code:string)=>Object.assign(new Error(message),{code});
const privateKeyPattern=/^private\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function s3Missing(env:StorageEnv){
  const missing:string[]=[];
  if(required(env,'DOCUMENT_OBJECT_STORAGE_ENABLED')!=='true')missing.push('DOCUMENT_OBJECT_STORAGE_ENABLED=true');
  if(!/^https:\/\//i.test(required(env,'S3_ENDPOINT')))missing.push('S3_ENDPOINT (HTTPS)');
  if(!required(env,'S3_BUCKET'))missing.push('S3_BUCKET');
  if(!required(env,'S3_ACCESS_KEY_ID'))missing.push('S3_ACCESS_KEY_ID');
  if(!required(env,'S3_SECRET_ACCESS_KEY'))missing.push('S3_SECRET_ACCESS_KEY');
  if(!required(env,'S3_REGION'))missing.push('S3_REGION (use auto for Cloudflare R2)');
  return missing;
}

function localMissing(env:StorageEnv){
  const missing:string[]=[];
  if(required(env,'DOCUMENT_LOCAL_STORAGE_ENABLED')!=='true')missing.push('DOCUMENT_LOCAL_STORAGE_ENABLED=true');
  if(!['development','test'].includes(env.NODE_ENV??''))missing.push('NODE_ENV must be development or test');
  const root=required(env,'DOCUMENT_LOCAL_STORAGE_PATH');
  if(root&&!isAbsolute(root))missing.push('DOCUMENT_LOCAL_STORAGE_PATH must be absolute');
  if(root&&resolve(root)===parse(resolve(root)).root)missing.push('DOCUMENT_LOCAL_STORAGE_PATH must not be a filesystem root');
  return missing;
}

export function privateObjectStorageState(env:StorageEnv=process.env):ObjectStorageState {
  const missing=s3Missing(env);
  if(!missing.length)return{configured:true,provider:'s3-compatible',missing:[],activation:'configured',message:'S3-compatible storage is configured; no provider request has been verified.'};
  const localBlockers=localMissing(env);
  if(!localBlockers.length)return{configured:true,provider:'local-filesystem',missing:[],activation:'configured',message:'Development-only local filesystem storage is configured; it is not suitable for production or shared deployment.'};
  return{configured:false,provider:'none',missing:[...missing,...localBlockers],activation:'disabled',message:'Private object storage is not configured; existing PostgreSQL documents remain available.'};
}

function safeEndpoint(raw:string){
  const url=new URL(raw);
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw new Error('Object storage endpoint must be a credential-free HTTPS origin.');
  return url;
}
function canonicalPath(endpoint:URL,bucket:string,key:string){
  const base=endpoint.pathname.replace(/\/$/,'');
  return `${base}/${encode(bucket)}/${key.split('/').map(encode).join('/')}`;
}
function canonicalQuery(entries:Array<[string,string]>){return entries.map(([key,value])=>[encode(key),encode(value)] as const).sort(([a,av],[b,bv])=>a.localeCompare(b)||(av.localeCompare(bv))).map(([key,value])=>`${key}=${value}`).join('&');}
function assertKey(key:string){if(!privateKeyPattern.test(key))throw storageError('Invalid private storage key.','OBJECT_STORAGE_INVALID_KEY');}

function localRoot(env:StorageEnv){
  const blockers=localMissing(env);
  if(blockers.length)throw storageError('Development-only local private object storage is unavailable.','OBJECT_STORAGE_NOT_CONFIGURED');
  const configured=required(env,'DOCUMENT_LOCAL_STORAGE_PATH');
  return resolve(configured||join(tmpdir(),'proofpath-private-documents'));
}

async function localDirectory(env:StorageEnv,create:boolean){
  const root=localRoot(env);
  if(create)await mkdir(root,{recursive:true,mode:0o700});
  let rootStat;
  try{rootStat=await lstat(root);}catch(error){throw error;}
  if(!rootStat.isDirectory()||rootStat.isSymbolicLink())throw storageError('Local object storage root must be a real directory.','OBJECT_STORAGE_LOCAL_PATH_INVALID');
  const privateDir=join(root,'private');
  if(create)await mkdir(privateDir,{recursive:true,mode:0o700});
  const privateStat=await lstat(privateDir);
  if(!privateStat.isDirectory()||privateStat.isSymbolicLink())throw storageError('Local object storage directory must not be a symbolic link.','OBJECT_STORAGE_LOCAL_PATH_INVALID');
  if((privateStat.mode&0o077)!==0)throw storageError('Local object storage directory permissions must be private to its owner.','OBJECT_STORAGE_LOCAL_PATH_INVALID');
  const realRoot=await realpath(root),realPrivate=await realpath(privateDir);
  if(realPrivate!==join(realRoot,'private'))throw storageError('Local object storage directory escapes its configured root.','OBJECT_STORAGE_LOCAL_PATH_INVALID');
  return{root:realRoot,directory:realPrivate};
}

function objectPath(directory:string,key:string){assertKey(key);return join(directory,key.slice('private/'.length));}

/** AWS Signature V4 presigned requests; no client-supplied object key is accepted. */
export function signPrivateObjectUrl(method:Method,key:string,options:{expiresSeconds?:number;contentType?:string;env?:StorageEnv;now?:Date}={}){
  const env=options.env??process.env;
  const state=privateObjectStorageState(env);
  if(!state.configured||state.provider!=='s3-compatible')throw storageError('S3-compatible private object storage is not configured.','OBJECT_STORAGE_NOT_CONFIGURED');
  assertKey(key);
  const expires=Math.max(60,Math.min(900,Math.floor(options.expiresSeconds??300)));
  const endpoint=safeEndpoint(required(env,'S3_ENDPOINT'));
  const region=required(env,'S3_REGION');
  const access=required(env,'S3_ACCESS_KEY_ID');
  const secret=required(env,'S3_SECRET_ACCESS_KEY');
  const now=options.now??new Date();
  const date=now.toISOString().replace(/[:-]|\.\d{3}/g,'');
  const day=date.slice(0,8);
  const scope=`${day}/${region}/s3/aws4_request`;
  const signedHeaders=method==='PUT'?'content-type;host':'host';
  const headers=method==='PUT'?`content-type:${options.contentType??'application/octet-stream'}\nhost:${endpoint.host}\n`:`host:${endpoint.host}\n`;
  const query=canonicalQuery([
    ['X-Amz-Algorithm','AWS4-HMAC-SHA256'],['X-Amz-Credential',`${access}/${scope}`],['X-Amz-Date',date],['X-Amz-Expires',String(expires)],['X-Amz-SignedHeaders',signedHeaders],
  ]);
  const uri=canonicalPath(endpoint,required(env,'S3_BUCKET'),key);
  const request=`${method}\n${uri}\n${query}\n${headers}\n${signedHeaders}\nUNSIGNED-PAYLOAD`;
  const requestHash=createHash('sha256').update(request).digest('hex');
  const stringToSign=`AWS4-HMAC-SHA256\n${date}\n${scope}\n${requestHash}`;
  const signingKey=hmac(hmac(hmac(hmac(`AWS4${secret}`,day),region),'s3'),'aws4_request');
  const finalSignature=createHmac('sha256',signingKey).update(stringToSign).digest('hex');
  const url=new URL(`${endpoint.origin}${uri}?${query}&X-Amz-Signature=${finalSignature}`);
  return{url:url.toString(),method,headers:method==='PUT'?{'content-type':options.contentType??'application/octet-stream'}:{},expiresAt:new Date(now.getTime()+expires*1000).toISOString()};
}

export function createPrivateObjectKey(){return `private/${randomUUID()}`;}

/** Writes a new private development object atomically; existing keys can never be overwritten. */
export async function writeLocalPrivateObject(key:string,content:Buffer,options:{env?:StorageEnv;maxBytes?:number}={}){
  const env=options.env??process.env;assertKey(key);
  const limit=options.maxBytes??5*1024*1024;
  if(!Buffer.isBuffer(content)||content.length<1||content.length>limit)throw storageError('Private object content is empty or exceeds its size limit.','OBJECT_STORAGE_OBJECT_TOO_LARGE');
  const {directory}=await localDirectory(env,true);const target=objectPath(directory,key);
  let handle;let created=false;
  try{
    handle=await open(target,fsConstants.O_WRONLY|fsConstants.O_CREAT|fsConstants.O_EXCL|(fsConstants.O_NOFOLLOW??0),0o600);
    created=true;
    await handle.writeFile(content);await handle.sync();
  }catch(error){
    if(handle){await handle.close().catch(()=>undefined);handle=undefined;}
    if(created)await unlink(target).catch(()=>undefined);
    if((error as NodeJS.ErrnoException).code==='EEXIST')throw storageError('Private object already exists.','OBJECT_STORAGE_OBJECT_EXISTS');
    throw storageError('Private object could not be stored.','OBJECT_STORAGE_WRITE_FAILED');
  }finally{if(handle)await handle.close().catch(()=>undefined);}
}

async function readLocalPrivateObject(key:string,options:{env?:StorageEnv;maxBytes?:number}={}){
  const env=options.env??process.env;assertKey(key);
  const limit=options.maxBytes??5*1024*1024;
  const {directory}=await localDirectory(env,false);const target=objectPath(directory,key);
  let handle;
  try{
    handle=await open(target,fsConstants.O_RDONLY|(fsConstants.O_NOFOLLOW??0));
    const stat=await handle.stat();
    if(!stat.isFile())throw storageError('Private object is not a regular file.','OBJECT_STORAGE_READ_FAILED');
    if(stat.size>limit)throw storageError('Private object exceeds its size limit.','OBJECT_STORAGE_OBJECT_TOO_LARGE');
    const content=await handle.readFile();
    if(content.length>limit)throw storageError('Private object exceeds its size limit.','OBJECT_STORAGE_OBJECT_TOO_LARGE');
    if(!content.length)throw storageError('Private object is empty.','OBJECT_STORAGE_OBJECT_TOO_LARGE');
    return content;
  }catch(error){
    if(error instanceof Error&&'code' in error&&typeof (error as {code?:unknown}).code==='string'&&String((error as {code:string}).code).startsWith('OBJECT_STORAGE_'))throw error;
    throw storageError('Private object retrieval failed.','OBJECT_STORAGE_READ_FAILED');
  }finally{if(handle)await handle.close().catch(()=>undefined);}
}

export async function readPrivateObject(key:string,options:{env?:StorageEnv;fetchImpl?:typeof fetch;maxBytes?:number;provider?:PrivateObjectProvider}={}){
  const env=options.env??process.env;
  const provider=options.provider??(privateObjectStorageState(env).provider==='local-filesystem'?'filesystem':'s3');
  if(provider==='filesystem')return readLocalPrivateObject(key,options);
  const signed=signPrivateObjectUrl('GET',key,{env,expiresSeconds:120});
  const response=await (options.fetchImpl??fetch)(signed.url,{method:'GET',signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw storageError('Private object retrieval failed.','OBJECT_STORAGE_READ_FAILED');
  const limit=options.maxBytes??5*1024*1024;
  const declared=Number(response.headers.get('content-length'));
  if(Number.isFinite(declared)&&declared>limit)throw storageError('Private object exceeds its size limit.','OBJECT_STORAGE_OBJECT_TOO_LARGE');
  const reader=response.body?.getReader();
  if(!reader)throw storageError('Private object response has no body.','OBJECT_STORAGE_READ_FAILED');
  const chunks:Buffer[]=[];let total=0;
  try{
    while(true){
      const next=await reader.read();if(next.done)break;
      const chunk=Buffer.from(next.value);total+=chunk.length;
      if(total>limit){await reader.cancel();throw storageError('Private object exceeds its size limit.','OBJECT_STORAGE_OBJECT_TOO_LARGE');}
      chunks.push(chunk);
    }
  }finally{reader.releaseLock();}
  if(!total)throw storageError('Private object is empty.','OBJECT_STORAGE_OBJECT_TOO_LARGE');
  return Buffer.concat(chunks,total);
}

export async function deletePrivateObject(key:string,options:{env?:StorageEnv;fetchImpl?:typeof fetch;provider?:PrivateObjectProvider}={}){
  const env=options.env??process.env;assertKey(key);
  const provider=options.provider??(privateObjectStorageState(env).provider==='local-filesystem'?'filesystem':'s3');
  if(provider==='filesystem'){
    let directory:string;
    try{directory=(await localDirectory(env,false)).directory;}
    catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return;throw error;}
    const target=objectPath(directory,key);
    try{await unlink(target);}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw storageError('Private object deletion failed.','OBJECT_STORAGE_DELETE_FAILED');}
    return;
  }
  const signed=signPrivateObjectUrl('DELETE',key,{env,expiresSeconds:120});
  const response=await (options.fetchImpl??fetch)(signed.url,{method:'DELETE',signal:AbortSignal.timeout(8000)});
  if(!response.ok&&response.status!==404)throw storageError('Private object deletion failed.','OBJECT_STORAGE_DELETE_FAILED');
}
