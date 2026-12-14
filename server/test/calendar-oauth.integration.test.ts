import { afterAll,beforeAll,describe,expect,it,vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase,pool } from '../db/index.js';
import { decryptCalendarToken } from '../src/modules/integrations/calendar-adapter.js';

const app=createApp();
const stamp=Date.now();
const email=`calendar-v41-${stamp}@proofpath.invalid`;
const otherEmail=`calendar-v41-other-${stamp}@proofpath.invalid`;
const password='Strong-local-test-password-42';
const agent=request.agent(app),other=request.agent(app);
let userId='',csrf='';
const envKeys=['CALENDAR_TOKEN_ENCRYPTION_KEY','GOOGLE_CALENDAR_CLIENT_ID','GOOGLE_CALENDAR_CLIENT_SECRET','GOOGLE_CALENDAR_REDIRECT_URI'] as const;
const prior=Object.fromEntries(envKeys.map(key=>[key,process.env[key]]));
const testKey=Buffer.alloc(32,9).toString('base64');
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});

beforeAll(async()=>{
  Object.assign(process.env,{CALENDAR_TOKEN_ENCRYPTION_KEY:testKey,GOOGLE_CALENDAR_CLIENT_ID:'synthetic-google-client',GOOGLE_CALENDAR_CLIENT_SECRET:'synthetic-google-secret',GOOGLE_CALENDAR_REDIRECT_URI:'https://proofpath.example.invalid/api/integrations/calendar/google/callback'});
  const firstCsrf=(await agent.get('/api/auth/csrf')).body.csrfToken as string;
  const created=await agent.post('/api/auth/register').set('x-csrf-token',firstCsrf).send({email,password,termsAccepted:true});
  expect(created.status).toBe(201);userId=created.body.user.id;
  await pool.query("UPDATE users SET age_band='18_plus' WHERE id=$1",[userId]);
  csrf=(await agent.get('/api/auth/csrf')).body.csrfToken as string;
});

afterAll(async()=>{vi.unstubAllGlobals();for(const key of envKeys){if(prior[key]===undefined)delete process.env[key];else process.env[key]=prior[key];}await closeDatabase();});

describe('calendar OAuth and sync workflow',()=>{
  it('requires auth and CSRF, binds one-use PKCE state to the current session, encrypts credentials and syncs only generic events',async()=>{
    expect((await request(app).get('/api/integrations/calendar/status')).status).toBe(401);
    expect((await agent.post('/api/integrations/calendar/google/connect').send({})).status).toBe(403);

    let tokenGrants=0;const apiCalls:Array<{method:string;url:string;authorization:string|null;body?:Record<string,unknown>}>=[];
    const fetchMock=vi.fn(async(input:string|URL,init?:RequestInit)=>{
      const url=String(input),method=init?.method??'GET';
      if(url==='https://accounts.google.com/.well-known/openid-configuration')return json({issuer:'https://accounts.google.com',authorization_endpoint:'https://accounts.google.com/o/oauth2/v2/auth',token_endpoint:'https://oauth2.googleapis.com/token',jwks_uri:'https://www.googleapis.com/oauth2/v3/certs',response_types_supported:['code'],subject_types_supported:['public'],id_token_signing_alg_values_supported:['RS256'],token_endpoint_auth_methods_supported:['client_secret_post'],grant_types_supported:['authorization_code','refresh_token'],code_challenge_methods_supported:['S256']});
      if(url==='https://oauth2.googleapis.com/token'){
        tokenGrants++;const body=new URLSearchParams(String(init?.body??''));
        if(body.get('grant_type')==='refresh_token')return json({access_token:'synthetic-refreshed-access-token',token_type:'Bearer',expires_in:3600,scope:'https://www.googleapis.com/auth/calendar.events'});
        expect(body.get('code')).toBe('synthetic-authorization-code');expect(body.get('code_verifier')).toMatch(/^[\w.-]+$/);expect(body.get('client_id')).toBe('synthetic-google-client');
        return json({access_token:'synthetic-initial-access-token',refresh_token:'synthetic-refresh-token',token_type:'Bearer',expires_in:3600,scope:'https://www.googleapis.com/auth/calendar.events'});
      }
      apiCalls.push({method,url,authorization:new Headers(init?.headers).get('authorization'),body:init?.body?JSON.parse(String(init.body)):undefined});
      if(method==='DELETE')return new Response(null,{status:204});
      return json({id:'synthetic-calendar-event'});
    });
    vi.stubGlobal('fetch',fetchMock);

    const started=await agent.post('/api/integrations/calendar/google/connect').set('x-csrf-token',csrf).send({});
    expect(started.status).toBe(200);
    const authorization=new URL(started.body.authorizationUrl);
    expect(authorization.hostname).toBe('accounts.google.com');expect(authorization.searchParams.get('code_challenge_method')).toBe('S256');
    expect(authorization.searchParams.get('access_type')).toBe('offline');expect(authorization.searchParams.get('scope')).toBe('https://www.googleapis.com/auth/calendar.events');
    const state=authorization.searchParams.get('state');expect(state).toBeTruthy();

    const otherCsrf=(await other.get('/api/auth/csrf')).body.csrfToken as string;
    const otherRegistration=await other.post('/api/auth/register').set('x-csrf-token',otherCsrf).send({email:otherEmail,password,termsAccepted:true});
    expect(otherRegistration.status).toBe(201);
    const crossSession=await other.get(`/api/integrations/calendar/google/callback?state=${encodeURIComponent(state!)}&code=synthetic-authorization-code`);
    expect(crossSession.status).toBe(303);expect(crossSession.headers.location).toContain('calendar=invalid');

    const callback=await agent.get(`/api/integrations/calendar/google/callback?state=${encodeURIComponent(state!)}&code=synthetic-authorization-code`);
    expect(callback.status).toBe(303);expect(callback.headers.location).toContain('calendar=connected');
    const replay=await agent.get(`/api/integrations/calendar/google/callback?state=${encodeURIComponent(state!)}&code=synthetic-authorization-code`);
    expect(replay.headers.location).toContain('calendar=invalid');expect(tokenGrants).toBe(1);
    const stored=await pool.query<{token_ciphertext:string}>('SELECT token_ciphertext FROM calendar_connections WHERE user_id=$1 AND provider=$2',[userId,'google']);
    expect(stored.rowCount).toBe(1);expect(stored.rows[0].token_ciphertext).not.toContain('synthetic-initial-access-token');
    expect(JSON.parse(decryptCalendarToken(stored.rows[0].token_ciphertext,{CALENDAR_TOKEN_ENCRYPTION_KEY:testKey} as NodeJS.ProcessEnv).replaceAll('\\u0000',''))).toMatchObject({access_token:'synthetic-initial-access-token',refresh_token:'synthetic-refresh-token'});
    const status=await agent.get('/api/integrations/calendar/status');expect(status.status).toBe(200);expect(status.body.providers.google).toMatchObject({configured:true,connected:true,scopes:['https://www.googleapis.com/auth/calendar.events']});
    expect(JSON.stringify(status.body)).not.toContain('synthetic-initial-access-token');
    expect((await other.get('/api/integrations/calendar/status')).body.providers.google.connected).toBe(false);

    const task=await pool.query<{id:string}>(`INSERT INTO pathfinder_tasks(user_id,stage_key,stage_order,title,due_date) VALUES($1,'pathfinder.stage.01',1,'Private test title','2027-01-03') RETURNING id`,[userId]);
    const sync1=await agent.post('/api/integrations/calendar/google/sync').set('x-csrf-token',csrf).send({});
    expect(sync1.status).toBe(200);expect(sync1.body).toMatchObject({status:'synced',created:1,updated:0,failed:0});
    expect(apiCalls[0].body).toMatchObject({summary:'ProofPath task deadline',start:{date:'2027-01-03'},end:{date:'2027-01-04'}});
    expect(JSON.stringify(apiCalls[0].body)).not.toContain('Private test title');
    const sync2=await agent.post('/api/integrations/calendar/google/sync').set('x-csrf-token',csrf).send({});
    expect(sync2.status).toBe(200);expect(sync2.body).toMatchObject({created:0,updated:1});
    await pool.query("UPDATE calendar_connections SET token_expires_at=now()-interval '1 minute' WHERE user_id=$1 AND provider='google'",[userId]);
    await pool.query("UPDATE pathfinder_tasks SET status='completed' WHERE id=$1 AND user_id=$2",[task.rows[0].id,userId]);
    const sync3=await agent.post('/api/integrations/calendar/google/sync').set('x-csrf-token',csrf).send({});
    expect(sync3.status).toBe(200);expect(sync3.body).toMatchObject({created:0,updated:0,deleted:1});expect(tokenGrants).toBe(2);
    expect(apiCalls.at(-1)?.authorization).toBe('Bearer synthetic-refreshed-access-token');
    expect((await pool.query('SELECT count(*)::int AS count FROM calendar_task_event_links WHERE user_id=$1',[userId])).rows[0].count).toBe(0);
    const removed=await agent.delete('/api/integrations/calendar/google').set('x-csrf-token',csrf);
    expect(removed.status).toBe(204);expect((await agent.get('/api/integrations/calendar/status')).body.providers.google.connected).toBe(false);
    expect((await pool.query('SELECT count(*)::int AS count FROM calendar_connections WHERE user_id=$1',[userId])).rows[0].count).toBe(0);
  });
});
