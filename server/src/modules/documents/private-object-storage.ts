import { createHash, createHmac, randomUUID } from 'node:crypto';

export type ObjectStorageState={configured:boolean;provider:'s3-compatible';missing:string[];activation:'disabled'|'configured';message:string};
type Method='GET'|'PUT'|'DELETE';
type StorageEnv=NodeJS.ProcessEnv;
const encode=(value:string)=>encodeURIComponent(value).replace(/[!'()*]/g,char=>`%${char.charCodeAt(0).toString(16).toUpperCase()}`);
const hmac=(key:string|Buffer,value:string)=>createHmac('sha256',key).update(value).digest();
function required(env:StorageEnv,key:string){return env[key]?.trim()??'';}

export function privateObjectStorageState(env:StorageEnv=process.env):ObjectStorageState {
  const missing:string[]=[];
  if(required(env,'DOCUMENT_OBJECT_STORAGE_ENABLED')!=='true')missing.push('DOCUMENT_OBJECT_STORAGE_ENABLED=true');
  if(!/^https:\/\//i.test(required(env,'S3_ENDPOINT')))missing.push('S3_ENDPOINT (HTTPS)');
  if(!required(env,'S3_BUCKET'))missing.push('S3_BUCKET');
  if(!required(env,'S3_ACCESS_KEY_ID'))missing.push('S3_ACCESS_KEY_ID');
  if(!required(env,'S3_SECRET_ACCESS_KEY'))missing.push('S3_SECRET_ACCESS_KEY');
  if(!required(env,'S3_REGION'))missing.push('S3_REGION (use auto for Cloudflare R2)');
  return{configured:missing.length===0,provider:'s3-compatible',missing,activation:missing.length?'disabled':'configured',message:missing.length?'Private object storage is not configured; existing PostgreSQL documents remain available.':'S3-compatible object storage credentials are configured; no provider request has been verified.'};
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
function canonicalQuery(entries:Array<[string,string]>){return entries.map(([key,value])=>[encode(key),encode(value)] as const).sort(([a, av],[b,bv])=>a.localeCompare(b)||(av.localeCompare(bv))).map(([key,value])=>`${key}=${value}`).join('&');}

/** AWS Signature V4 presigned requests; no client-supplied object key is accepted. */
export function signPrivateObjectUrl(method:Method,key:string,options:{expiresSeconds?:number;contentType?:string;env?:StorageEnv;now?:Date}={}){
  const env=options.env??process.env;
  const state=privateObjectStorageState(env);
  if(!state.configured)throw Object.assign(new Error('Private object storage is not configured.'),{code:'OBJECT_STORAGE_NOT_CONFIGURED'});
  if(!/^private\/[a-f0-9-]{36}$/.test(key))throw Object.assign(new Error('Invalid private storage key.'),{code:'OBJECT_STORAGE_INVALID_KEY'});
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

export async function readPrivateObject(key:string,options:{env?:StorageEnv;fetchImpl?:typeof fetch;maxBytes?:number}={}){
  const signed=signPrivateObjectUrl('GET',key,{env:options.env,expiresSeconds:120});
  const response=await (options.fetchImpl??fetch)(signed.url,{method:'GET',signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw Object.assign(new Error('Private object retrieval failed.'),{code:'OBJECT_STORAGE_READ_FAILED'});
  const limit=options.maxBytes??5*1024*1024;
  const declared=Number(response.headers.get('content-length'));
  if(Number.isFinite(declared)&&declared>limit)throw Object.assign(new Error('Private object exceeds its size limit.'),{code:'OBJECT_STORAGE_OBJECT_TOO_LARGE'});
  const reader=response.body?.getReader();
  if(!reader)throw Object.assign(new Error('Private object response has no body.'),{code:'OBJECT_STORAGE_READ_FAILED'});
  const chunks:Buffer[]=[];let total=0;
  try{
    while(true){
      const next=await reader.read();if(next.done)break;
      const chunk=Buffer.from(next.value);total+=chunk.length;
      if(total>limit){await reader.cancel();throw Object.assign(new Error('Private object exceeds its size limit.'),{code:'OBJECT_STORAGE_OBJECT_TOO_LARGE'});}
      chunks.push(chunk);
    }
  }finally{reader.releaseLock();}
  if(!total)throw Object.assign(new Error('Private object is empty.'),{code:'OBJECT_STORAGE_OBJECT_TOO_LARGE'});
  return Buffer.concat(chunks,total);
}

export async function deletePrivateObject(key:string,options:{env?:StorageEnv;fetchImpl?:typeof fetch}={}){
  const signed=signPrivateObjectUrl('DELETE',key,{env:options.env,expiresSeconds:120});
  const response=await (options.fetchImpl??fetch)(signed.url,{method:'DELETE',signal:AbortSignal.timeout(8000)});
  if(!response.ok&&response.status!==404)throw Object.assign(new Error('Private object deletion failed.'),{code:'OBJECT_STORAGE_DELETE_FAILED'});
}
