import { createHash } from 'node:crypto';
import { Router } from 'express';
import { authorizationCodeGrant, buildAuthorizationUrl, calculatePKCECodeChallenge, discovery, randomPKCECodeVerifier, randomState, refreshTokenGrant, type Configuration } from 'openid-client';
import { pool } from '../../../db/index.js';
import { requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, forbidden } from '../../lib.js';
import { calendarTokenEncryptionReady, decryptCalendarToken, encryptCalendarToken, mapPathfinderTaskToCalendarEvent, type CalendarProvider } from './calendar-adapter.js';
import { createCalendarProviderAdapter } from './calendar-providers.js';

type ProviderSettings={provider:CalendarProvider;issuer:URL;clientId:string;clientSecret:string;redirectUri:string;scopes:string[]};
type StoredTokens={access_token:string;refresh_token:string;expires_in:number};
const providers:CalendarProvider[]=['google','outlook'];
const clientCache=new Map<CalendarProvider,{key:string;promise:Promise<Configuration>}>();

function settings(provider:CalendarProvider,env:NodeJS.ProcessEnv=process.env):ProviderSettings|undefined{
  const google=provider==='google';
  const clientId=(env[google?'GOOGLE_CALENDAR_CLIENT_ID':'MICROSOFT_CALENDAR_CLIENT_ID']??'').trim();
  const clientSecret=(env[google?'GOOGLE_CALENDAR_CLIENT_SECRET':'MICROSOFT_CALENDAR_CLIENT_SECRET']??'').trim();
  const redirectUri=(env[google?'GOOGLE_CALENDAR_REDIRECT_URI':'MICROSOFT_CALENDAR_REDIRECT_URI']??'').trim();
  if(!clientId||!clientSecret||!redirectUri||!calendarTokenEncryptionReady(env))return undefined;
  let redirect:URL;try{redirect=new URL(redirectUri);}catch{return undefined;}
  const localAllowed=env.NODE_ENV!=='production'&&redirect.protocol==='http:'&&['localhost','127.0.0.1'].includes(redirect.hostname);
  if((redirect.protocol!=='https:'&&!localAllowed)||redirect.username||redirect.password||redirect.hash)return undefined;
  if(google)return{provider,issuer:new URL('https://accounts.google.com'),clientId,clientSecret,redirectUri,scopes:['https://www.googleapis.com/auth/calendar.events']};
  const tenant=(env.MICROSOFT_CALENDAR_TENANT??'common').trim();
  if(!/^(common|organizations|consumers|[0-9a-f-]{36})$/i.test(tenant))return undefined;
  return{provider,issuer:new URL(`https://login.microsoftonline.com/${tenant}/v2.0`),clientId,clientSecret,redirectUri,scopes:['offline_access','https://graph.microsoft.com/Calendars.ReadWrite']};
}

function stateHash(state:string){return createHash('sha256').update(state).digest('hex');}
function currentConfiguration(provider:CalendarProvider,config:ProviderSettings){
  const key=createHash('sha256').update(config.clientId).update('\0').update(config.clientSecret).update('\0').update(config.issuer.href).digest('hex');
  const cached=clientCache.get(provider);if(cached?.key===key)return cached.promise;
  const promise=discovery(config.issuer,config.clientId,{client_secret:config.clientSecret});
  clientCache.set(provider,{key,promise});
  promise.catch(()=>{if(clientCache.get(provider)?.promise===promise)clientCache.delete(provider);});
  return promise;
}

function redirectToSettings(res:import('express').Response,result:string){return res.redirect(303,`/app/settings?calendar=${encodeURIComponent(result)}`);}
function queryString(value:unknown,maxLength=2048){return typeof value==='string'&&value.length>0&&value.length<=maxLength?value:null;}
function readStoredTokens(ciphertext:string,env:NodeJS.ProcessEnv=process.env):StoredTokens{
  const value=JSON.parse(decryptCalendarToken(ciphertext,env)) as Partial<StoredTokens>;
  if(typeof value.access_token!=='string'||typeof value.refresh_token!=='string'||typeof value.expires_in!=='number')throw new Error('Stored calendar credentials are invalid.');
  return value as StoredTokens;
}

async function freshAccessToken(userId:string,provider:CalendarProvider,env:NodeJS.ProcessEnv=process.env){
  const rows=await pool.query<{token_ciphertext:string;token_expires_at:Date|string}>('SELECT token_ciphertext,token_expires_at FROM calendar_connections WHERE user_id=$1 AND provider=$2',[userId,provider]);
  if(!rows.rowCount)throw badRequest('Connect a calendar before starting synchronization.');
  const config=settings(provider,env);if(!config)throw badRequest('Calendar integration is not configured.');
  let tokens=readStoredTokens(rows.rows[0].token_ciphertext,env);
  if(new Date(rows.rows[0].token_expires_at).getTime()<Date.now()+60_000){
    const response=await refreshTokenGrant(await currentConfiguration(provider,config),tokens.refresh_token);
    if(typeof response.access_token!=='string'||typeof response.expires_in!=='number')throw badRequest('Calendar authorization expired. Reconnect the provider.');
    tokens={access_token:response.access_token,refresh_token:typeof response.refresh_token==='string'?response.refresh_token:tokens.refresh_token,expires_in:response.expires_in};
    await pool.query('UPDATE calendar_connections SET token_ciphertext=$1,token_expires_at=now()+($2::text||\' seconds\')::interval,updated_at=now() WHERE user_id=$3 AND provider=$4',[encryptCalendarToken(JSON.stringify(tokens),env),String(tokens.expires_in),userId,provider]);
  }
  return tokens.access_token;
}

const router=Router();
router.use(requireAuth);

router.get('/status',asyncRoute(async(req,res)=>{
  const connected=await pool.query<{provider:CalendarProvider;connected_at:Date|string;granted_scopes:string[]}>('SELECT provider,connected_at,granted_scopes FROM calendar_connections WHERE user_id=$1 ORDER BY provider',[req.user!.id]);
  const byProvider=Object.fromEntries(connected.rows.map(row=>[row.provider,{connected:true,connectedAt:row.connected_at,scopes:row.granted_scopes}]));
  res.json({providers:Object.fromEntries(providers.map(provider=>{const saved=byProvider[provider];return[provider,{configured:Boolean(settings(provider)),...(saved??{}),connected:Boolean(saved)}];}))});
}));

router.post('/:provider/connect',requireCsrf,asyncRoute(async(req,res)=>{
  const provider=req.params.provider as CalendarProvider;if(!providers.includes(provider))throw badRequest('Choose a supported calendar provider.');
  if(req.user!.role!=='student'||req.user!.age_band!=='18_plus')throw forbidden('Calendar linking is currently available only to adult Student accounts.');
  const config=settings(provider);if(!config)throw badRequest('Calendar integration is not configured.');
  if(!req.sessionId)throw forbidden('A current authenticated session is required.');
  const client=await currentConfiguration(provider,config);
  const state=randomState(),verifier=randomPKCECodeVerifier(),challenge=await calculatePKCECodeChallenge(verifier);
  await pool.query('DELETE FROM calendar_oauth_states WHERE user_id=$1 AND expires_at<=now()',[req.user!.id]);
  await pool.query('INSERT INTO calendar_oauth_states(state_hash,user_id,session_id,provider,code_verifier_ciphertext,expires_at) VALUES($1,$2,$3,$4,$5,now()+interval \'10 minutes\')',[stateHash(state),req.user!.id,req.sessionId,provider,encryptCalendarToken(verifier)]);
  const parameters:Record<string,string>={redirect_uri:config.redirectUri,scope:config.scopes.join(' '),response_type:'code',state,code_challenge:challenge,code_challenge_method:'S256',prompt:'consent'};
  if(provider==='google'){parameters.access_type='offline';parameters.include_granted_scopes='true';}
  const authorizationUrl=buildAuthorizationUrl(client,parameters);
  res.json({authorizationUrl:authorizationUrl.href,provider,scopes:config.scopes});
}));

// OAuth callbacks are cross-site top-level GETs; the one-use state is bound to this user and session.
router.get('/:provider/callback',asyncRoute(async(req,res)=>{
  const provider=req.params.provider as CalendarProvider;if(!providers.includes(provider))return redirectToSettings(res,'unsupported');
  const state=queryString(req.query.state,256);if(!state||!req.sessionId)return redirectToSettings(res,'invalid');
  const claimed=await pool.query<{code_verifier_ciphertext:string}>('UPDATE calendar_oauth_states SET consumed_at=now() WHERE state_hash=$1 AND user_id=$2 AND session_id=$3 AND provider=$4 AND expires_at>now() AND consumed_at IS NULL RETURNING code_verifier_ciphertext',[stateHash(state),req.user!.id,req.sessionId,provider]);
  if(!claimed.rowCount)return redirectToSettings(res,'invalid');
  const codeVerifier=decryptCalendarToken(claimed.rows[0].code_verifier_ciphertext);
  await pool.query('DELETE FROM calendar_oauth_states WHERE state_hash=$1 AND user_id=$2',[stateHash(state),req.user!.id]);
  if(queryString(req.query.error,80))return redirectToSettings(res,'cancelled');
  const code=queryString(req.query.code);const config=settings(provider);if(!code||!config)return redirectToSettings(res,'unavailable');
  try{
    const callbackUrl=new URL(config.redirectUri);
    for(const key of ['code','state','error','error_description','error_uri']){const value=queryString(req.query[key]);if(value)callbackUrl.searchParams.set(key,value);}
    const tokens=await authorizationCodeGrant(await currentConfiguration(provider,config),callbackUrl,{expectedState:state,pkceCodeVerifier:codeVerifier});
    if(typeof tokens.access_token!=='string'||typeof tokens.expires_in!=='number')return redirectToSettings(res,'unavailable');
    const previous=await pool.query<{token_ciphertext:string}>('SELECT token_ciphertext FROM calendar_connections WHERE user_id=$1 AND provider=$2',[req.user!.id,provider]);
    const oldRefresh=previous.rowCount?readStoredTokens(previous.rows[0].token_ciphertext).refresh_token:null;
    const refreshToken=typeof tokens.refresh_token==='string'?tokens.refresh_token:oldRefresh;
    if(!refreshToken)return redirectToSettings(res,'reconnect');
    const scopes=typeof tokens.scope==='string'?tokens.scope.split(/\s+/).filter(Boolean):config.scopes;
    const granted=new Set(scopes.flatMap(scope=>[scope.toLowerCase(),scope.split('/').at(-1)!.toLowerCase()]));
    const required=config.scopes.filter(scope=>scope!=='offline_access');
    if(required.some(scope=>!granted.has(scope.toLowerCase())&&!granted.has(scope.split('/').at(-1)!.toLowerCase())))return redirectToSettings(res,'scope');
    const stored:StoredTokens={access_token:tokens.access_token,refresh_token:refreshToken,expires_in:tokens.expires_in};
    await pool.query(`INSERT INTO calendar_connections(user_id,provider,token_ciphertext,granted_scopes,token_expires_at)
      VALUES($1,$2,$3,$4,now()+($5::text||' seconds')::interval)
      ON CONFLICT(user_id,provider) DO UPDATE SET token_ciphertext=EXCLUDED.token_ciphertext,granted_scopes=EXCLUDED.granted_scopes,token_expires_at=EXCLUDED.token_expires_at,updated_at=now()`,[req.user!.id,provider,encryptCalendarToken(JSON.stringify(stored)),scopes,String(tokens.expires_in)]);
    return redirectToSettings(res,'connected');
  }catch{return redirectToSettings(res,'unavailable');}
}));

router.post('/:provider/sync',requireCsrf,asyncRoute(async(req,res)=>{
  const provider=req.params.provider as CalendarProvider;if(!providers.includes(provider))throw badRequest('Choose a supported calendar provider.');
  if(req.user!.role!=='student'||req.user!.age_band!=='18_plus')throw forbidden('Calendar linking is currently available only to adult Student accounts.');
  const accessToken=await freshAccessToken(req.user!.id,provider);const adapter=createCalendarProviderAdapter(provider);
  const [tasks,links]=await Promise.all([
    pool.query<{id:string;due_date:string|null;status:string}>('SELECT id,due_date::text,status FROM pathfinder_tasks WHERE user_id=$1 ORDER BY due_date NULLS LAST,created_at,id',[req.user!.id]),
    pool.query<{task_id:string;external_event_id:string}>('SELECT task_id,external_event_id FROM calendar_task_event_links WHERE user_id=$1 AND provider=$2',[req.user!.id,provider]),
  ]);
  const existing=new Map(links.rows.map(link=>[link.task_id,link.external_event_id]));
  const active=new Set(tasks.rows.filter(task=>task.due_date&&task.status!=='completed'&&task.status!=='cancelled').map(task=>task.id));
  let created=0,updated=0,deleted=0,failed=0;
  for(const task of tasks.rows){
    if(!task.due_date||task.status==='completed'||task.status==='cancelled')continue;
    try{
      const event=mapPathfinderTaskToCalendarEvent({userId:req.user!.id,taskId:task.id,dueDate:task.due_date});
      const remote=existing.has(task.id)
        ?await adapter.update({accessToken,calendarId:'primary',externalEventId:existing.get(task.id)!,event})
        :await adapter.create({accessToken,calendarId:'primary',event});
      await pool.query(`INSERT INTO calendar_task_event_links(user_id,provider,task_id,external_event_id,synced_at) VALUES($1,$2,$3,$4,now())
        ON CONFLICT(user_id,provider,task_id) DO UPDATE SET external_event_id=EXCLUDED.external_event_id,synced_at=now()`,[req.user!.id,provider,task.id,remote.externalEventId]);
      if(remote.status==='created')created++;else updated++;
    }catch{failed++;}
  }
  for(const [taskId,externalEventId] of existing){if(active.has(taskId))continue;try{await adapter.delete({accessToken,calendarId:'primary',externalEventId});await pool.query('DELETE FROM calendar_task_event_links WHERE user_id=$1 AND provider=$2 AND task_id=$3',[req.user!.id,provider,taskId]);deleted++;}catch{failed++;}}
  res.status(failed?207:200).json({provider,status:failed?'partial':'synced',created,updated,deleted,failed});
}));

router.delete('/:provider',requireCsrf,asyncRoute(async(req,res)=>{
  const provider=req.params.provider as CalendarProvider;if(!providers.includes(provider))throw badRequest('Choose a supported calendar provider.');
  const client=await pool.connect();
  try{await client.query('BEGIN');await client.query('DELETE FROM calendar_task_event_links WHERE user_id=$1 AND provider=$2',[req.user!.id,provider]);await client.query('DELETE FROM calendar_connections WHERE user_id=$1 AND provider=$2',[req.user!.id,provider]);await client.query('COMMIT');}
  catch(error){await client.query('ROLLBACK');throw error;}
  finally{client.release();}
  res.status(204).end();
}));

export default router;
