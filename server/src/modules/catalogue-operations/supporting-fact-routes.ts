import { createHash } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import type { PoolClient } from 'pg';
import { pool } from '../../../db/index.js';
import { requireAdmin, requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, notFound, requireUuid } from '../../lib.js';
import { isIsoAlpha2CountryCode } from './validation.js';
import { loadSupportingFacts, supportingFactHash, type Fact, type FactKind } from '../catalogue-gates/supporting-facts.js';

const router = Router();
router.use(requireAuth,requireAdmin);
const uuid = z.string().uuid();
const kindSchema = z.enum(['rule','track','cycle']);
const ruleSchema = z.object({
  sourceId:uuid, trackId:uuid.optional(), ruleType:z.enum(['citizenship','residency']),
  operator:z.enum(['equals','one_of','none_of','not_required']),
  valueText:z.string().trim().min(2).max(2000),
  countries:z.array(z.object({countryCode:z.string().transform(v=>v.toUpperCase()),treatment:z.enum(['included','excluded'])})).max(250).default([]),
});
const trackSchema = z.object({sourceId:uuid,name:z.string().trim().min(2).max(240),
  degreeLevel:z.enum(['undergraduate','masters','doctorate','one_tier','postdoctoral','other','unknown'])});
const cycleSchema = z.object({sourceId:uuid,trackId:uuid,code:z.string().trim().min(2).max(120),
  entryYear:z.number().int().min(2000).max(2100),status:z.enum(['announced','upcoming','open','closed','cancelled','unknown']),
  deadlineState:z.enum(['published','unannounced','rolling','unknown']),deadlineDate:z.string().date().nullable().optional(),
  applicationUrl:z.string().url().nullable().optional()});
const decisionSchema = z.object({decision:z.enum(['APPROVE_CLAIM','REJECT_CLAIM','REQUEST_MORE_EVIDENCE']),
  rationale:z.string().trim().min(5).max(2000),snapshotSha256:z.string().regex(/^[a-f0-9]{64}$/),factHash:z.string().regex(/^[a-f0-9]{64}$/)});

function parseType(value: string | string[]): 'programs'|'scholarships' {
  const type = Array.isArray(value) ? value[0] : value;
  if (type !== 'programs' && type !== 'scholarships') throw badRequest('Choose a programme or scholarship.');
  return type;
}
function conflict(message:string) { return Object.assign(new Error(message),{status:409,code:'CATALOGUE_FACT_CHANGED'}); }
async function lockRecord(client:PoolClient,type:'programs'|'scholarships',id:string) {
  const record=(await client.query('SELECT * FROM '+(type==='programs'?'academic_programs':'scholarships')+' WHERE id=$1 FOR UPDATE',[id])).rows[0];
  if(!record)throw notFound('Catalogue record not found.');
  if(!['in_review','draft'].includes(record.status))throw conflict('Return this record to review before changing supporting facts.');
  return record;
}
async function recordSource(db:{query:(text:string,values?:any[])=>Promise<{rows:any[]}>},type:'programs'|'scholarships',id:string,sourceId:string) {
  const table=type==='programs'?'university_sources':'scholarship_sources';
  const column=type==='programs'?'program_id':'scholarship_id';
  const source=(await db.query(`SELECT s.*,r.id AS review_id,r.outcome,r.snapshot_sha256,
    a.sha256 AS artifact_sha256,a.snapshot_bytes FROM ${table} s
    LEFT JOIN LATERAL (SELECT * FROM catalogue_source_reviews WHERE ${type==='programs'?'education_source_id':'scholarship_source_id'}=s.id ORDER BY checked_at DESC,id DESC LIMIT 1) r ON true
    LEFT JOIN catalogue_source_review_snapshots a ON a.source_review_id=r.id
    WHERE s.id=$1 AND s.${column}=$2`,[sourceId,id])).rows[0];
  if(!source)throw badRequest('The source does not belong to this record.');
  return source;
}
function currentSnapshot(source:any) {
  const bytes=source.snapshot_bytes;
  return source.source_type==='official' && source.source_use_classification!=='prohibited'
    && source.freshness_status==='officially_verified' && source.outcome==='verified'
    && source.checked_at && new Date(source.checked_at).getTime()<=Date.now()
    && new Date(source.checked_at).getTime()>=Date.now()-365*86400000
    && (!source.next_review_at || new Date(source.next_review_at).getTime()>Date.now())
    && bytes && source.snapshot_sha256===source.artifact_sha256
    && createHash('sha256').update(Buffer.from(bytes)).digest('hex')===source.snapshot_sha256;
}
async function audit(client:PoolClient,actor:string,action:string,type:string,id:string,metadata:object) {
  await client.query('INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,$2,$3,$4,$5::jsonb)',[actor,action,type,id,JSON.stringify(metadata)]);
}
async function resetLifecycle(client:PoolClient,type:'programs'|'scholarships',id:string) {
  await client.query(`UPDATE ${type==='programs'?'academic_programs':'scholarships'} SET lifecycle_state='CANDIDATE',verification_status='unverified',updated_at=now() WHERE id=$1`,[id]);
}
function factList(facts:Awaited<ReturnType<typeof loadSupportingFacts>>,kind:FactKind):Fact[] {
  return kind==='rule'?facts.rules:kind==='track'?facts.tracks:facts.cycles;
}
function validateRule(x:z.infer<typeof ruleSchema>,type:'programs'|'scholarships') {
  const codes=x.countries.map(c=>c.countryCode);
  if(codes.some(code=>!isIsoAlpha2CountryCode(code))||new Set(codes).size!==codes.length
    ||(x.operator==='not_required'&&codes.length>0)||(x.operator==='equals'&&codes.length!==1)
    ||(['one_of','none_of'].includes(x.operator)&&!codes.length)
    ||x.countries.some(c=>c.treatment!==(x.operator==='none_of'?'excluded':'included')))throw badRequest('Country values and treatment must match the selected operator.');
  if((type==='scholarships')!==Boolean(x.trackId))throw badRequest('Select a scholarship track only for scholarship rules.');
}
function validateCycle(x:z.infer<typeof cycleSchema>) {
  if((x.deadlineState==='published')!==Boolean(x.deadlineDate))throw badRequest('A published deadline requires its exact date; leave other dates blank.');
  if(x.applicationUrl&&!/^https?:\/\//i.test(x.applicationUrl))throw badRequest('Application URL must use HTTP or HTTPS.');
}

router.get('/:type/:id',asyncRoute(async(req,res)=>{
  const type=parseType(req.params.type), id=requireUuid(Array.isArray(req.params.id)?req.params.id[0]:req.params.id);
  const table=type==='programs'?'academic_programs':'scholarships';
  if(!(await pool.query('SELECT id FROM '+table+' WHERE id=$1',[id])).rowCount)throw notFound('Catalogue record not found.');
  const facts=await loadSupportingFacts(pool,type,id);
  const sources=(await pool.query(`SELECT id,url,title,source_type,freshness_status FROM ${type==='programs'?'university_sources':'scholarship_sources'} WHERE ${type==='programs'?'program_id':'scholarship_id'}=$1 ORDER BY created_at,id`,[id])).rows;
  const result=async(kind:FactKind,rows:Fact[])=>Promise.all(rows.map(async fact=>{
    const source=fact.source_id?await recordSource(pool,type,id,fact.source_id):null;
    return {...fact,factHash:supportingFactHash(kind,fact),snapshotSha256:source&&currentSnapshot(source)?source.snapshot_sha256:null};
  }));
  res.json({sources,rules:await result('rule',facts.rules),tracks:await result('track',facts.tracks),cycles:await result('cycle',facts.cycles)});
}));

router.post('/:type/:id/tracks',requireCsrf,asyncRoute(async(req,res)=>{
  const type=parseType(req.params.type),id=requireUuid(Array.isArray(req.params.id)?req.params.id[0]:req.params.id);
  const parsed=trackSchema.safeParse(req.body);
  if(type!=='scholarships'||!parsed.success)throw badRequest('Provide a scholarship track and its source.');
  const x=parsed.data,client=await pool.connect();
  try{
    await client.query('BEGIN');await lockRecord(client,type,id);await recordSource(client,type,id,x.sourceId);
    const duplicate=await client.query('SELECT id FROM scholarship_tracks WHERE scholarship_id=$1 AND lower(track_name)=lower($2) AND degree_level=$3',[id,x.name,x.degreeLevel]);
    if(duplicate.rowCount)throw conflict('A matching track already exists.');
    const row=(await client.query('INSERT INTO scholarship_tracks(scholarship_id,track_name,degree_level,source_id) VALUES($1,$2,$3,$4) RETURNING id',[id,x.name,x.degreeLevel,x.sourceId])).rows[0];
    await resetLifecycle(client,type,id);await audit(client,req.user!.id,'catalogue.track.created',type,id,{trackId:row.id,sourceId:x.sourceId});
    await client.query('COMMIT');res.status(201).json(row);
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}));

router.post('/:type/:id/rules',requireCsrf,asyncRoute(async(req,res)=>{
  const type=parseType(req.params.type),id=requireUuid(Array.isArray(req.params.id)?req.params.id[0]:req.params.id);
  const parsed=ruleSchema.safeParse(req.body);if(!parsed.success)throw badRequest('Provide an explicit country rule, source and source text.');
  const x=parsed.data;validateRule(x,type);
  const client=await pool.connect();
  try{
    await client.query('BEGIN');await lockRecord(client,type,id);await recordSource(client,type,id,x.sourceId);
    if(x.trackId&&!(await client.query('SELECT id FROM scholarship_tracks WHERE id=$1 AND scholarship_id=$2',[x.trackId,id])).rowCount)throw badRequest('Track does not belong to this scholarship.');
    const duplicate=await client.query(`SELECT id FROM catalogue_eligibility_rules WHERE
      ${type==='programs'?'program_id':'scholarship_track_id'}=$1 AND rule_type=$2 AND operator=$3 AND value_text=$4`,[x.trackId??id,x.ruleType,x.operator,x.valueText]);
    if(duplicate.rowCount)throw conflict('A matching country rule already exists.');
    const row=(await client.query(`INSERT INTO catalogue_eligibility_rules(program_id,scholarship_track_id,rule_type,operator,value_state,value_text,source_family,education_source_id,scholarship_source_id)
      VALUES($1,$2,$3,$4,'known',$5,$6,$7,$8) RETURNING id`,[type==='programs'?id:null,x.trackId??null,x.ruleType,x.operator,x.valueText,type==='programs'?'education':'scholarship',type==='programs'?x.sourceId:null,type==='scholarships'?x.sourceId:null])).rows[0];
    for(const c of x.countries)await client.query('INSERT INTO catalogue_eligibility_countries(rule_id,country_code,treatment) VALUES($1,$2,$3)',[row.id,c.countryCode,c.treatment]);
    await resetLifecycle(client,type,id);await audit(client,req.user!.id,'catalogue.rule.created',type,id,{ruleId:row.id,sourceId:x.sourceId});
    await client.query('COMMIT');res.status(201).json(row);
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}));

router.post('/:type/:id/cycles',requireCsrf,asyncRoute(async(req,res)=>{
  const type=parseType(req.params.type),id=requireUuid(Array.isArray(req.params.id)?req.params.id[0]:req.params.id);
  const parsed=cycleSchema.safeParse(req.body);
  if(type!=='scholarships'||!parsed.success)throw badRequest('Provide an award cycle and its source.');
  const x=parsed.data;
  validateCycle(x);
  const client=await pool.connect();
  try{
    await client.query('BEGIN');await lockRecord(client,type,id);await recordSource(client,type,id,x.sourceId);
    if(!(await client.query('SELECT id FROM scholarship_tracks WHERE id=$1 AND scholarship_id=$2',[x.trackId,id])).rowCount)throw badRequest('Track does not belong to this scholarship.');
    if((await client.query('SELECT id FROM scholarship_cycles WHERE track_id=$1 AND cycle_code=$2',[x.trackId,x.code])).rowCount)throw conflict('A matching cycle already exists.');
    const row=(await client.query(`INSERT INTO scholarship_cycles(track_id,cycle_code,entry_year,cycle_status,deadline_state,deadline_precision,application_closes_date,application_url,source_id)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,[x.trackId,x.code,x.entryYear,x.status,x.deadlineState,x.deadlineDate?'date':'unknown',x.deadlineDate??null,x.applicationUrl??null,x.sourceId])).rows[0];
    await resetLifecycle(client,type,id);await audit(client,req.user!.id,'catalogue.cycle.created',type,id,{cycleId:row.id,sourceId:x.sourceId});
    await client.query('COMMIT');res.status(201).json(row);
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}));

// Corrections retain the complete prior fact in the audit log and invalidate
// its old review. A stale editor cannot overwrite a newer correction.
router.patch('/:type/:id/:kind/:factId',requireCsrf,asyncRoute(async(req,res)=>{
  const type=parseType(req.params.type),id=requireUuid(Array.isArray(req.params.id)?req.params.id[0]:req.params.id);
  const kind=kindSchema.safeParse(req.params.kind),factId=requireUuid(Array.isArray(req.params.factId)?req.params.factId[0]:req.params.factId);
  const body=z.object({factHash:z.string().regex(/^[a-f0-9]{64}$/),values:z.unknown()}).safeParse(req.body);
  if(!kind.success||!body.success)throw badRequest('Provide the current fact hash and corrected values.');
  const k=kind.data,client=await pool.connect();
  try{
    await client.query('BEGIN');await lockRecord(client,type,id);
    const before=factList(await loadSupportingFacts(client,type,id),k).find(f=>f.id===factId);
    if(!before)throw notFound('Supporting fact not found on this record.');
    if(supportingFactHash(k,before)!==body.data.factHash)throw conflict('This fact changed; reload before editing.');
    if(k==='rule'){
      const parsed=ruleSchema.safeParse(body.data.values);if(!parsed.success)throw badRequest('Provide a valid country rule.');
      const x=parsed.data;validateRule(x,type);await recordSource(client,type,id,x.sourceId);
      if(x.trackId&&!(await client.query('SELECT id FROM scholarship_tracks WHERE id=$1 AND scholarship_id=$2',[x.trackId,id])).rowCount)throw badRequest('Track does not belong to this scholarship.');
      const duplicate=await client.query(`SELECT id FROM catalogue_eligibility_rules WHERE ${type==='programs'?'program_id':'scholarship_track_id'}=$1 AND rule_type=$2 AND operator=$3 AND value_text=$4 AND id<>$5`,[x.trackId??id,x.ruleType,x.operator,x.valueText,factId]);
      if(duplicate.rowCount)throw conflict('A matching country rule already exists.');
      await client.query(`UPDATE catalogue_eligibility_rules SET scholarship_track_id=$2,rule_type=$3,operator=$4,value_state='known',value_text=$5,value_json=NULL,
        education_source_id=$6,scholarship_source_id=$7,verification_status='unverified',checked_at=NULL WHERE id=$1`,
        [factId,x.trackId??null,x.ruleType,x.operator,x.valueText,type==='programs'?x.sourceId:null,type==='scholarships'?x.sourceId:null]);
      await client.query('DELETE FROM catalogue_eligibility_countries WHERE rule_id=$1',[factId]);
      for(const c of x.countries)await client.query('INSERT INTO catalogue_eligibility_countries(rule_id,country_code,treatment) VALUES($1,$2,$3)',[factId,c.countryCode,c.treatment]);
    }else if(k==='track'){
      const parsed=trackSchema.safeParse(body.data.values);if(type!=='scholarships'||!parsed.success)throw badRequest('Provide a valid scholarship track.');
      const x=parsed.data;await recordSource(client,type,id,x.sourceId);
      if((await client.query('SELECT id FROM scholarship_tracks WHERE scholarship_id=$1 AND lower(track_name)=lower($2) AND degree_level=$3 AND id<>$4',[id,x.name,x.degreeLevel,factId])).rowCount)throw conflict('A matching track already exists.');
      await client.query('UPDATE scholarship_tracks SET track_name=$2,degree_level=$3,source_id=$4,source_checked_at=NULL WHERE id=$1',[factId,x.name,x.degreeLevel,x.sourceId]);
    }else{
      const parsed=cycleSchema.safeParse(body.data.values);if(type!=='scholarships'||!parsed.success)throw badRequest('Provide a valid award cycle.');
      const x=parsed.data;validateCycle(x);await recordSource(client,type,id,x.sourceId);
      if(!(await client.query('SELECT id FROM scholarship_tracks WHERE id=$1 AND scholarship_id=$2',[x.trackId,id])).rowCount)throw badRequest('Track does not belong to this scholarship.');
      if((await client.query('SELECT id FROM scholarship_cycles WHERE track_id=$1 AND cycle_code=$2 AND id<>$3',[x.trackId,x.code,factId])).rowCount)throw conflict('A matching cycle already exists.');
      await client.query(`UPDATE scholarship_cycles SET track_id=$2,cycle_code=$3,entry_year=$4,cycle_status=$5,deadline_state=$6,
        deadline_precision=$7,application_closes_date=$8,application_url=$9,source_id=$10,verification_status='unverified',checked_at=NULL WHERE id=$1`,
        [factId,x.trackId,x.code,x.entryYear,x.status,x.deadlineState,x.deadlineDate?'date':'unknown',x.deadlineDate??null,x.applicationUrl??null,x.sourceId]);
    }
    const after=factList(await loadSupportingFacts(client,type,id),k).find(f=>f.id===factId);
    await resetLifecycle(client,type,id);
    await audit(client,req.user!.id,'catalogue.supporting_fact.corrected',type,id,{kind:k,factId,before,after,previousHash:body.data.factHash,newHash:after&&supportingFactHash(k,after)});
    await client.query('COMMIT');res.json({id:factId,requiresReview:true});
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}));

router.post('/:type/:id/:kind/:factId/review',requireCsrf,asyncRoute(async(req,res)=>{
  const type=parseType(req.params.type),id=requireUuid(Array.isArray(req.params.id)?req.params.id[0]:req.params.id);
  const kind=kindSchema.safeParse(req.params.kind),factId=requireUuid(Array.isArray(req.params.factId)?req.params.factId[0]:req.params.factId);
  const parsed=decisionSchema.safeParse(req.body);
  if(!kind.success||!parsed.success)throw badRequest('Provide an exact fact, snapshot and review decision.');
  const x=parsed.data,k=kind.data,client=await pool.connect();
  try{
    await client.query('BEGIN');await lockRecord(client,type,id);
    const facts=await loadSupportingFacts(client,type,id),fact=factList(facts,k).find(row=>row.id===factId);
    if(!fact||!fact.source_id)throw notFound('Source-linked supporting fact not found on this record.');
    const source=await recordSource(client,type,id,fact.source_id);
    if(!currentSnapshot(source)||source.snapshot_sha256!==x.snapshotSha256||supportingFactHash(k,fact)!==x.factHash)throw conflict('The fact or official snapshot changed; reload before reviewing.');
    if(x.decision==='APPROVE_CLAIM'&&((k==='rule'&&fact.value_state!=='known')||(k==='cycle'&&fact.cycle_status==='unknown')))throw badRequest('Unknown facts cannot be approved.');
    const table=k==='rule'?'catalogue_eligibility_rules':k==='track'?'scholarship_tracks':'scholarship_cycles';
    if(k==='track')await client.query('UPDATE '+table+' SET source_checked_at=CASE WHEN $2 THEN now() ELSE NULL END WHERE id=$1',[factId,x.decision==='APPROVE_CLAIM']);
    else await client.query('UPDATE '+table+' SET verification_status=$2,checked_at=CASE WHEN $2=\'officially_verified\' THEN now() ELSE NULL END WHERE id=$1',[factId,x.decision==='APPROVE_CLAIM'?'officially_verified':'unverified']);
    const referenceId='catalogue:'+type+':'+id+':'+k+':'+factId;
    const prior=await client.query("SELECT id FROM reviewer_decision_ledger WHERE reference_type='claim' AND reference_id=$1 ORDER BY created_at DESC,id DESC LIMIT 1",[referenceId]);
    const metadata={surface:'catalogue-supporting-fact',supportingKind:k,supportingId:factId,factHash:x.factHash,sourceId:fact.source_id,sourceReviewId:source.review_id};
    const decision=(await client.query("INSERT INTO reviewer_decision_ledger(reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,supersedes_decision_id,audit_metadata) VALUES('claim',$1,$2,$3,$4,$5,$6,$7,$8::jsonb) RETURNING id",[referenceId,id,req.user!.id,x.decision,x.rationale,x.snapshotSha256,prior.rows[0]?.id??null,JSON.stringify(metadata)])).rows[0];
    await resetLifecycle(client,type,id);await audit(client,req.user!.id,'catalogue.supporting_fact.reviewed',type,id,{...metadata,decisionId:decision.id,decision:x.decision});
    await client.query('COMMIT');res.status(201).json({decisionId:decision.id});
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}));

export default router;
