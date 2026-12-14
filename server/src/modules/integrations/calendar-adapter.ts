import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export type CalendarProvider='google'|'outlook';
export type CalendarEvent={idempotencyKey:string;summary:string;description:string;startsAt:string;endsAt:string;timeZone:'UTC';allDay?:boolean};
export type CalendarRemoteEvent={externalEventId:string;status:'created'|'updated'|'deleted'};
export interface CalendarProviderAdapter {
  readonly provider:CalendarProvider;
  create(input:{accessToken:string;calendarId:string;event:CalendarEvent}):Promise<CalendarRemoteEvent>;
  update(input:{accessToken:string;calendarId:string;externalEventId:string;event:CalendarEvent}):Promise<CalendarRemoteEvent>;
  delete(input:{accessToken:string;calendarId:string;externalEventId:string}):Promise<CalendarRemoteEvent>;
}

function encryptionKey(env:NodeJS.ProcessEnv){
  const raw=env.CALENDAR_TOKEN_ENCRYPTION_KEY?.trim()??'';
  if(!raw)throw Object.assign(new Error('Calendar token encryption is not configured.'),{code:'CALENDAR_TOKEN_KEY_NOT_CONFIGURED'});
  const key=Buffer.from(raw,'base64');
  if(key.length!==32)throw Object.assign(new Error('Calendar token key must be a base64-encoded 32-byte key.'),{code:'CALENDAR_TOKEN_KEY_INVALID'});
  return key;
}
export function encryptCalendarToken(value:string,env:NodeJS.ProcessEnv=process.env){
  if(!value||value.length>8192)throw new Error('Invalid OAuth token value.');
  const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',encryptionKey(env),nonce);
  const encrypted=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);
  return `v1.${nonce.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${encrypted.toString('base64url')}`;
}
export function decryptCalendarToken(payload:string,env:NodeJS.ProcessEnv=process.env){
  const [version,nonce,tag,ciphertext,...rest]=payload.split('.');
  if(version!=='v1'||!nonce||!tag||!ciphertext||rest.length)throw new Error('Invalid encrypted calendar token format.');
  const decipher=createDecipheriv('aes-256-gcm',encryptionKey(env),Buffer.from(nonce,'base64url'));
  decipher.setAuthTag(Buffer.from(tag,'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext,'base64url')),decipher.final()]).toString('utf8');
}

/** Uses a generic task label and no student-provided details in provider calendar payloads. */
export function mapTaskToCalendarEvent(input:{userId:string;taskId:string;dueAt:string}) :CalendarEvent{
  const due=new Date(input.dueAt);
  if(!Number.isFinite(due.getTime()))throw new Error('Calendar task deadline is invalid.');
  const end=new Date(due.getTime()+30*60_000);
  const idempotencyKey=createHash('sha256').update(`proofpath-calendar-v1:${input.userId}:${input.taskId}`).digest('hex');
  return{idempotencyKey,summary:'ProofPath task deadline',description:'A private task deadline from your ProofPath workspace.',startsAt:due.toISOString(),endsAt:end.toISOString(),timeZone:'UTC'};
}

/** Pathfinder due dates have no time component, so they are exported as private all-day events. */
export function mapPathfinderTaskToCalendarEvent(input:{userId:string;taskId:string;dueDate:string}):CalendarEvent{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate))throw new Error('Calendar task date is invalid.');
  const start=new Date(`${input.dueDate}T00:00:00.000Z`);
  if(!Number.isFinite(start.getTime())||start.toISOString().slice(0,10)!==input.dueDate)throw new Error('Calendar task date is invalid.');
  const end=new Date(start.getTime()+24*60*60_000);
  return{
    idempotencyKey:createHash('sha256').update(`proofpath-calendar-pathfinder-v1:${input.userId}:${input.taskId}`).digest('hex'),
    summary:'ProofPath task deadline',description:'A private task deadline from your ProofPath workspace.',
    startsAt:start.toISOString(),endsAt:end.toISOString(),timeZone:'UTC',allDay:true,
  };
}

export function calendarTokenEncryptionReady(env:NodeJS.ProcessEnv=process.env){try{encryptionKey(env);return true;}catch{return false;}}
