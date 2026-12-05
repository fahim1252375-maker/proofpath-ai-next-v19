import { Router } from 'express';
import { z } from 'zod';
import type { PoolClient } from 'pg';
import { pool } from '../../../db/index.js';
import { requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, notFound, requireUuid } from '../../lib.js';
import { bundleTypes, canonicalManifestHash, parseCsv, parentBundleTypes, parentOrder, requiredHeaders, sha256, validateBundleRow, type BundleFile, type BundleType, type ParsedBundleRow } from './bundle-utils.js';

const router=Router();
const fileSchema=z.object({name:z.string().min(1).max(120),type:z.enum(bundleTypes),sha256:z.string().regex(/^[0-9a-f]{64}$/),row_count:z.number().int().min(0).max(500),content:z.string().max(80_000)});
const manifestSchema=z.object({version:z.literal(1),source_system:z.string().trim().min(2).max(100).regex(/^[a-zA-Z0-9._-]+$/),files:z.array(fileSchema).min(1).max(20),sha256:z.string().regex(/^[0-9a-f]{64}$/)});
const sourceHeaders=['source_url','source_title','official_organization','source_type','review_notes','retrieved_at','next_review_at','licence_name','licence_version','licence_url','licence_scope','attribution_required','automation_permitted','update_cadence','reporting_period'];
const allowedHeaders:Record<BundleType,string[]>={
 institutions:['external_key','official_name','country_code','website_url','city','region','institution_type','description',...sourceHeaders],
 programmes:['external_key','institution_key','official_title','degree_level','subject','duration_months','tuition_amount','tuition_currency','tuition_period','application_url','entry_year','teaching_language','study_mode','campus',...sourceHeaders],
 scholarships:['external_key','title','organization','country_code','degree_level','subject','summary',...sourceHeaders],
 tracks:['external_key','scholarship_key','track_name','degree_level','provider_category','award_basis','destination_scope','description',...sourceHeaders],
 cycles:['external_key','track_key','cycle_code','academic_year','entry_year','cycle_status','application_opens_at','application_opens_date','application_closes_at','application_closes_date','deadline_timezone','local_deadline_text','deadline_state','deadline_precision','application_url','notes',...sourceHeaders],
 destinations:['track_key','country_code',...sourceHeaders],
 funding:['cycle_key','component_type','coverage_type','amount','currency','coverage_percent','amount_period','coverage_text',...sourceHeaders],
 eligibility:['target_type','target_key','rule_type','operator','value_state','value_json','value_text','academic_year','country_codes','country_treatment',...sourceHeaders],
 equivalencies:['program_key','country_code','qualification_name','qualification_board','equivalency_state','minimum_grade_text','minimum_grade_value','grade_scale','notes','academic_year',...sourceHeaders],
 requirements:['program_key','requirement_type','label','value_text','value_number','unit','entry_year',...sourceHeaders],
 routes:['external_key','target_type','target_key','route_type','sequence_number','label','url','required','route_status',...sourceHeaders],
 deadlines:['route_key','deadline_stage','deadline_state','deadline_at','deadline_date','deadline_timezone','local_deadline_text','precision',...sourceHeaders],
};
const parentKeyFields:Partial<Record<BundleType,Array<{field:string;type:BundleType}>>>= {
 programmes:[{field:'institution_key',type:'institutions'}],
 tracks:[{field:'scholarship_key',type:'scholarships'}],
 cycles:[{field:'track_key',type:'tracks'}],
 destinations:[{field:'track_key',type:'tracks'}],
 funding:[{field:'cycle_key',type:'cycles'}],
 eligibility:[], equivalencies:[{field:'program_key',type:'programmes'}],
 requirements:[{field:'program_key',type:'programmes'}],
 routes:[], deadlines:[{field:'route_key',type:'routes'}],
};
const rowKey=(sourceSystem:string,key:string)=>`${sourceSystem}\u0000${key}`;
const text=(row:Record<string,string>,key:string)=>row[key]?.trim()||'';
const numericOrNull=(value:string)=>value.trim()?Number(value):null;
const dateOrNull=(value:string)=>value.trim()?value.trim():null;
const parseBoolean=(value:string,defaultValue=true)=>value.trim()?['true','yes','1'].includes(value.trim().toLowerCase()):defaultValue;
const canonicalName=(value:string)=>value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const validUrl=(value:string)=>{try{const u=new URL(value);return u.protocol==='http:'||u.protocol==='https:'}catch{return false}};

type Candidate={parsed:ParsedBundleRow;externalKey:string;parentType:BundleType|undefined;parentKey:string|undefined;recordType:BundleType|undefined;status:'valid'|'duplicate'|'invalid'};

function parseManifest(input:unknown):{manifest:BundleFile[];sourceSystem:string;hash:string;rows:ParsedBundleRow[];candidates:Candidate[];error?:string} {
  const parsed=manifestSchema.safeParse(input);
  if(!parsed.success)return {manifest:[],sourceSystem:'',hash:'',rows:[],candidates:[],error:`Invalid bundle manifest: ${parsed.error.issues.map(x=>`${x.path.join('.')}: ${x.message}`).join('; ')}`};
  const m=parsed.data;
  if(new Set(m.files.map(f=>f.name)).size!==m.files.length)return {manifest:m.files,sourceSystem:m.source_system,hash:m.sha256,rows:[],candidates:[],error:'Bundle file names must be unique.'};
  if(m.files.some(f=>f.name.includes('/')||f.name.includes('\\')||f.name==='.'||f.name==='..'))return {manifest:m.files,sourceSystem:m.source_system,hash:m.sha256,rows:[],candidates:[],error:'Bundle file names cannot include paths.'};
  if(m.files.reduce((n,f)=>n+f.content.length,0)>85_000)return {manifest:m.files,sourceSystem:m.source_system,hash:m.sha256,rows:[],candidates:[],error:'Combined bundle content must not exceed 85 KB per dry-run.'};
  const noHash={version:m.version as 1,source_system:m.source_system,files:m.files.map(({name,type,sha256,row_count})=>({name,type,sha256,row_count}))};
  if(canonicalManifestHash(noHash)!==m.sha256)return {manifest:m.files,sourceSystem:m.source_system,hash:m.sha256,rows:[],candidates:[],error:'Manifest SHA-256 does not match its canonical manifest fields.'};
  let lastOrder=-1,rowNumber=1;
  const rows:ParsedBundleRow[]=[];
  const allKeys=new Map<string,{type:BundleType;rowNumber:number;status:'valid'|'duplicate'|'invalid'}>();
  const candidates:Candidate[]=[];
  for(const f of m.files){
    if(sha256(f.content)!==f.sha256)return {manifest:m.files,sourceSystem:m.source_system,hash:m.sha256,rows:[],candidates:[],error:`SHA-256 mismatch for ${f.name}.`};
    const order=parentOrder[f.type];
    if(order<lastOrder)return {manifest:m.files,sourceSystem:m.source_system,hash:m.sha256,rows:[],candidates:[],error:'Bundle files must be ordered parent-first.'};
    lastOrder=order;
    const csv=parseCsv(f.content);
    if(csv.error)return {manifest:m.files,sourceSystem:m.source_system,hash:m.sha256,rows:[],candidates:[],error:`${f.name}: ${csv.error}`};
    if(csv.rows.length!==f.row_count||csv.rows.length>500)return {manifest:m.files,sourceSystem:m.source_system,hash:m.sha256,rows:[],candidates:[],error:`${f.name}: declared row count does not match parsed rows or exceeds 500.`};
    const unknown=csv.headers.filter(h=>!allowedHeaders[f.type].includes(h));
    if(unknown.length)return {manifest:m.files,sourceSystem:m.source_system,hash:m.sha256,rows:[],candidates:[],error:`${f.name}: unsupported headers: ${unknown.join(', ')}.`};
    const missing=requiredHeaders[f.type].filter(h=>!csv.headers.includes(h));
    if(missing.length)return {manifest:m.files,sourceSystem:m.source_system,hash:m.sha256,rows:[],candidates:[],error:`${f.name}: required headers missing: ${missing.join(', ')}.`};
    for(let i=0;i<csv.rows.length;i++){
      const raw=Object.fromEntries(csv.headers.map((h,j)=>[h,csv.rows[i][j]??'']));
      const errs=validateBundleRow(f.type,raw);
      const ext=text(raw,'external_key');
      if(parentBundleTypes.has(f.type)&&!ext)errs.push('external_key is required for parent entities');
      const item:ParsedBundleRow={fileName:f.name,type:f.type,sourceSystem:m.source_system,line:i+2,raw,errors:[...new Set(errs)],duplicateDetails:[]};
      rows.push(item);
      if(ext){
        const k=rowKey(m.source_system,ext);
        if(allKeys.has(k)){item.errors.push('external_key is duplicated inside this bundle');allKeys.set(k,{type:f.type,rowNumber,status:'invalid'});}
        else allKeys.set(k,{type:f.type,rowNumber,status:item.errors.length?'invalid':'valid'});
      }
      const parent=(parentKeyFields[f.type]||[])[0];
      let parentType:BundleType|undefined=parent?.type;let parentKey:string|undefined=parent?text(raw,parent.field):undefined;
      let recordType:BundleType|undefined=parentBundleTypes.has(f.type)?f.type:undefined;
      if(f.type==='eligibility'||f.type==='routes'){
        const target=text(raw,'target_type');
        const expected=f.type==='eligibility'?['program','scholarship_track']:['program','scholarship_cycle'];
        if(!expected.includes(target))item.errors.push(`target_type must be one of ${expected.join(' or ')}`);
        parentType=target==='program'?'programmes':target==='scholarship_track'?'tracks':target==='scholarship_cycle'?'cycles':undefined;
        parentKey=text(raw,'target_key');
        recordType=f.type==='routes'?'routes':undefined;
      }
      if(f.type==='requirements')recordType=undefined;
      if(f.type==='equivalencies'||f.type==='funding'||f.type==='destinations'||f.type==='deadlines')recordType=undefined;
      const candidate:Candidate={parsed:item,externalKey:ext,parentType,parentKey,recordType,status:item.errors.length?'invalid':'valid'};
      candidates.push(candidate);
      rowNumber++;
    }
  }
  for(const c of candidates){
    if(c.recordType&&c.externalKey&&allKeys.get(rowKey(m.source_system,c.externalKey))?.status==='invalid'&&!c.parsed.errors.includes('external_key is duplicated inside this bundle')) c.parsed.errors.push('external_key is not unique and valid within this bundle');
    if(c.parentType&&c.parentKey){
      const parent=allKeys.get(rowKey(m.source_system,c.parentKey));
      if(parent&&parent.type!==c.parentType)c.parsed.errors.push(`parent key ${c.parentKey} refers to ${parent.type}, expected ${c.parentType}`);
      else if(parent&&parent.rowNumber>=rowNumberFor(candidates,c.parsed))c.parsed.errors.push(`parent ${c.parentKey} must appear earlier in the bundle`);
      else if(parent&&parent.status==='invalid')c.parsed.errors.push(`parent ${c.parentKey} has an invalid bundle row`);
    }
    c.parsed.errors=[...new Set(c.parsed.errors)];
    c.status=c.parsed.errors.length?'invalid':c.status;
  }
  return {manifest:m.files,sourceSystem:m.source_system,hash:m.sha256,rows,candidates};
}
function rowNumberFor(candidates:Candidate[],row:ParsedBundleRow){return candidates.indexOf(candidates.find(c=>c.parsed===row)!)+1;}

async function resolveExternal(client:PoolClient,sourceSystem:string,key:string,expected:BundleType):Promise<string|null>{
  const col:Record<BundleType,string>={institutions:'university_id',programmes:'program_id',scholarships:'scholarship_id',tracks:'scholarship_track_id',cycles:'scholarship_cycle_id',destinations:'',funding:'',eligibility:'',equivalencies:'',requirements:'',routes:'application_route_id',deadlines:''};
  const column=col[expected]; if(!column)return null;
  const q=await client.query(`SELECT ${column} AS id FROM catalogue_external_keys WHERE source_system=$1 AND external_key=$2 AND ${column} IS NOT NULL`,[sourceSystem,key]);
  return q.rowCount?String(q.rows[0].id):null;
}

async function addSource(client:PoolClient,family:'education'|'scholarship',parentId:string,parentType:'university'|'program'|'scholarship',row:Record<string,string>):Promise<string>{
  const url=text(row,'source_url'),title=text(row,'source_title'),organization=text(row,'official_organization')||null,type=text(row,'source_type').toLowerCase(),notes=text(row,'review_notes')||'Imported for manual source verification.';
  const checked=text(row,'retrieved_at')||null,next=text(row,'next_review_at')||null;
  const source=family==='education'
    ?await client.query(`INSERT INTO university_sources(${parentType==='university'?'university_id':'program_id'},url,title,official_organization,source_type,freshness_status,checked_at,next_review_at,review_notes) VALUES($1,$2,$3,$4,$5,'unverified',$6,$7,$8) RETURNING id`,[parentId,url,title,organization,type,checked,next,notes])
    :await client.query('INSERT INTO scholarship_sources(scholarship_id,url,title,official_organization,source_type,freshness_status,checked_at,next_review_at,review_notes) VALUES($1,$2,$3,$4,$5,\'unverified\',$6,$7,$8) RETURNING id',[parentId,url,title,organization,type,checked,next,notes]);
  const id=String(source.rows[0].id);
  const metadata=['licence_name','licence_version','licence_url','licence_scope','attribution_required','automation_permitted','update_cadence','reporting_period'].some(k=>text(row,k));
  if(metadata){
    const vals=[text(row,'licence_name')||null,text(row,'licence_version')||null,text(row,'licence_url')||null,text(row,'licence_scope')||null,text(row,'attribution_required')?['true','yes'].includes(text(row,'attribution_required').toLowerCase()):null,text(row,'automation_permitted')||'unknown',text(row,'update_cadence')||null,text(row,'reporting_period')||null,checked];
    await client.query(`INSERT INTO catalogue_source_metadata(${family==='education'?'education_source_id':'scholarship_source_id'},licence_name,licence_version,licence_url,licence_scope,attribution_required,automation_permitted,update_cadence,reporting_period,checked_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,[id,...vals]);
  }
  return id;
}

async function insertBundleRow(client:PoolClient,sourceSystem:string,type:BundleType,row:Record<string,string>):Promise<string>{
  let id='';
  const txt=(k:string)=>text(row,k);
  const idFor=async(k:string,expected:BundleType)=>{const found=await resolveExternal(client,sourceSystem,txt(k),expected);if(!found)throw new Error(`Missing committed parent key ${txt(k)} (${expected})`);return found;};
  if(type==='institutions'){
    const result=await client.query("INSERT INTO universities(official_name,country_code,website_url,city,region,institution_type,description,status,verification_status) VALUES($1,$2,$3,$4,$5,$6,$7,'in_review','unverified') RETURNING id",[txt('official_name'),txt('country_code').toUpperCase(),txt('website_url')||null,txt('city')||null,txt('region')||null,txt('institution_type')||null,txt('description')||'']);id=String(result.rows[0].id);
    const sid=await addSource(client,'education',id,'university',row);
    for(const [field,value] of [['official_name',txt('official_name')],['country_code',txt('country_code').toUpperCase()],['website_url',txt('website_url')]] as const)if(value)await client.query("INSERT INTO education_field_evidence(university_id,field_name,field_value,source_id,verification_status,checked_at) VALUES($1,$2,$3,$4,'unverified',$5)",[id,field,value,sid,txt('retrieved_at')||null]);
  } else if(type==='programmes'){
    const universityId=await idFor('institution_key','institutions');
    const result=await client.query("INSERT INTO academic_programs(university_id,official_title,degree_level,subject,duration_months,tuition_amount,tuition_currency,tuition_period,application_url,entry_year,teaching_language,study_mode,campus,status,verification_status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'in_review','unverified') RETURNING id",[universityId,txt('official_title'),txt('degree_level'),txt('subject'),numericOrNull(txt('duration_months')),numericOrNull(txt('tuition_amount')),txt('tuition_currency')?txt('tuition_currency').toUpperCase():null,txt('tuition_period')||null,txt('application_url')||null,numericOrNull(txt('entry_year')),txt('teaching_language')||null,txt('study_mode')||null,txt('campus')||null]);id=String(result.rows[0].id);
    const sid=await addSource(client,'education',id,'program',row);
    for(const [field,value] of [['official_title',txt('official_title')],['degree_level',txt('degree_level')],['subject',txt('subject')],['tuition_amount',txt('tuition_amount')?`${txt('tuition_amount')} ${txt('tuition_currency')} ${txt('tuition_period')}`:''],['application_url',txt('application_url')]] as const)if(value)await client.query("INSERT INTO education_field_evidence(program_id,field_name,field_value,source_id,entry_year,verification_status,checked_at) VALUES($1,$2,$3,$4,$5,'unverified',$6)",[id,field,value,sid,numericOrNull(txt('entry_year')),txt('retrieved_at')||null]);
  } else if(type==='scholarships'){
    const result=await client.query("INSERT INTO scholarships(title,organization,country_code,degree_level,subject,summary,status,verification_status) VALUES($1,$2,$3,$4,$5,$6,'in_review','unverified') RETURNING id",[txt('title'),txt('organization'),txt('country_code')?txt('country_code').toUpperCase():null,txt('degree_level'),txt('subject')||null,txt('summary')||'']);id=String(result.rows[0].id);
    const sid=await addSource(client,'scholarship',id,'scholarship',row);
    for(const [field,value] of [['title',txt('title')],['organization',txt('organization')],['country_code',txt('country_code').toUpperCase()],['degree_level',txt('degree_level')]] as const)if(value)await client.query("INSERT INTO scholarship_field_evidence(scholarship_id,source_id,field_name,field_value,verification_status,checked_at) VALUES($1,$2,$3,$4,'unverified',$5)",[id,sid,field,value,txt('retrieved_at')||null]);
  } else if(type==='tracks'){
    const scholarshipId=await idFor('scholarship_key','scholarships');
    const result=await client.query("INSERT INTO scholarship_tracks(scholarship_id,track_name,degree_level,provider_category,award_basis,destination_scope,description,source_id,source_checked_at) VALUES($1,$2,$3,$4,$5,$6,$7,NULL,NULL) RETURNING id",[scholarshipId,txt('track_name'),txt('degree_level'),txt('provider_category'),txt('award_basis'),txt('destination_scope'),txt('description')||'']);id=String(result.rows[0].id);
    const sid=await addSource(client,'scholarship',scholarshipId,'scholarship',row);await client.query('UPDATE scholarship_tracks SET source_id=$2,source_checked_at=$3 WHERE id=$1',[id,sid,txt('retrieved_at')||null]);
  } else if(type==='cycles'){
    const trackId=await idFor('track_key','tracks'),track=await client.query('SELECT scholarship_id FROM scholarship_tracks WHERE id=$1',[trackId]);
    const sid=await addSource(client,'scholarship',String(track.rows[0].scholarship_id),'scholarship',row);
    const result=await client.query("INSERT INTO scholarship_cycles(track_id,cycle_code,academic_year,entry_year,cycle_status,application_opens_at,application_opens_date,application_closes_at,application_closes_date,deadline_timezone,local_deadline_text,deadline_state,deadline_precision,application_url,source_id,verification_status,checked_at,next_review_at,notes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'unverified',$16,$17,$18) RETURNING id",[trackId,txt('cycle_code'),txt('academic_year')||null,numericOrNull(txt('entry_year')),txt('cycle_status')||'unknown',dateOrNull(txt('application_opens_at')),dateOrNull(txt('application_opens_date')),dateOrNull(txt('application_closes_at')),dateOrNull(txt('application_closes_date')),txt('deadline_timezone')||null,txt('local_deadline_text')||null,txt('deadline_state')||'unknown',txt('deadline_precision')||'unknown',txt('application_url')||null,sid,txt('retrieved_at')||null,txt('next_review_at')||null,txt('notes')||'']);id=String(result.rows[0].id);
  } else if(type==='destinations'){
    const trackId=await idFor('track_key','tracks');const track=await client.query('SELECT scholarship_id FROM scholarship_tracks WHERE id=$1',[trackId]);const sid=await addSource(client,'scholarship',String(track.rows[0].scholarship_id),'scholarship',row);
    const result=await client.query("INSERT INTO scholarship_track_destinations(track_id,country_code,source_id,verification_status,checked_at) VALUES($1,$2,$3,'unverified',$4) ON CONFLICT(track_id,country_code) DO NOTHING RETURNING track_id",[trackId,txt('country_code').toUpperCase(),sid,txt('retrieved_at')||null]);
    if(!result.rowCount)throw new Error('Destination already exists for this scholarship track');await client.query('UPDATE scholarship_track_destinations SET source_id=$3 WHERE track_id=$1 AND country_code=$2',[trackId,txt('country_code').toUpperCase(),sid]);id=trackId;
  } else if(type==='funding'){
    const cycleId=await idFor('cycle_key','cycles');const q=await client.query('SELECT st.scholarship_id FROM scholarship_cycles c JOIN scholarship_tracks st ON st.id=c.track_id WHERE c.id=$1',[cycleId]);const sid=await addSource(client,'scholarship',String(q.rows[0].scholarship_id),'scholarship',row);
    const result=await client.query("INSERT INTO scholarship_funding_components(cycle_id,component_type,coverage_type,amount,currency,coverage_percent,amount_period,coverage_text,source_id,verification_status,checked_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'unverified',$10) RETURNING id",[cycleId,txt('component_type'),txt('coverage_type'),numericOrNull(txt('amount')),txt('currency')?txt('currency').toUpperCase():null,numericOrNull(txt('coverage_percent')),txt('amount_period'),txt('coverage_text')||'',sid,txt('retrieved_at')||null]);id=String(result.rows[0].id);
  } else if(type==='eligibility'){
    const target=text(row,'target_type'),key=text(row,'target_key');let programId:string|null=null,trackId:string|null=null,family:'education'|'scholarship';let parentId:string;
    if(target==='program'){family='education';parentId=await idFor('target_key','programmes');programId=parentId;}else{family='scholarship';parentId=await idFor('target_key','tracks');trackId=parentId;}
    let sid:string;if(family==='education'){const q=await client.query('SELECT university_id FROM academic_programs WHERE id=$1',[parentId]);sid=await addSource(client,'education',parentId,'program',row);}else{const q=await client.query('SELECT scholarship_id FROM scholarship_tracks WHERE id=$1',[parentId]);sid=await addSource(client,'scholarship',String(q.rows[0].scholarship_id),'scholarship',row);}
    const valueJson=text(row,'value_json')?JSON.parse(text(row,'value_json')):null;
    const result=await client.query("INSERT INTO catalogue_eligibility_rules(program_id,scholarship_track_id,rule_type,operator,value_state,value_json,value_text,source_family,education_source_id,scholarship_source_id,verification_status,checked_at,academic_year) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,'unverified',$11,$12) RETURNING id",[programId,trackId,text(row,'rule_type'),text(row,'operator')||'unknown',text(row,'value_state')||'unknown',valueJson===null?null:JSON.stringify(valueJson),text(row,'value_text')||null,family,family==='education'?sid:null,family==='scholarship'?sid:null,text(row,'retrieved_at')||null,text(row,'academic_year')||null]);id=String(result.rows[0].id);
    if(text(row,'country_codes'))for(const code of text(row,'country_codes').split('|').map(x=>x.trim()).filter(Boolean))await client.query('INSERT INTO catalogue_eligibility_countries(rule_id,country_code,treatment) VALUES($1,$2,$3)',[id,code.toUpperCase(),text(row,'country_treatment')||'included']);
  } else if(type==='equivalencies'){
    const programId=await idFor('program_key','programmes');const sid=await addSource(client,'education',programId,'program',row);
    const result=await client.query("INSERT INTO programme_qualification_equivalencies(program_id,country_code,qualification_name,qualification_board,equivalency_state,minimum_grade_text,minimum_grade_value,grade_scale,notes,academic_year,source_id,verification_status,checked_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'unverified',$12) RETURNING id",[programId,text(row,'country_code').toUpperCase(),text(row,'qualification_name'),text(row,'qualification_board')||null,text(row,'equivalency_state')||'unknown',text(row,'minimum_grade_text')||null,numericOrNull(text(row,'minimum_grade_value')),text(row,'grade_scale')||null,text(row,'notes')||'',text(row,'academic_year')||null,sid,text(row,'retrieved_at')||null]);id=String(result.rows[0].id);
  } else if(type==='requirements'){
    const programId=await idFor('program_key','programmes');const sid=await addSource(client,'education',programId,'program',row);
    const result=await client.query("INSERT INTO admission_requirements(program_id,source_id,requirement_type,label,value_text,value_number,unit,entry_year,verification_status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'unverified') RETURNING id",[programId,sid,text(row,'requirement_type'),text(row,'label'),text(row,'value_text')||null,numericOrNull(text(row,'value_number')),text(row,'unit')||null,numericOrNull(text(row,'entry_year'))]);id=String(result.rows[0].id);
  } else if(type==='routes'){
    const target=text(row,'target_type'),family=target==='program'?'education':'scholarship';let programId:string|null=null,cycleId:string|null=null,sid:string;
    if(target==='program'){programId=await idFor('target_key','programmes');sid=await addSource(client,'education',programId,'program',row);}else{cycleId=await idFor('target_key','cycles');const q=await client.query('SELECT st.scholarship_id FROM scholarship_cycles c JOIN scholarship_tracks st ON st.id=c.track_id WHERE c.id=$1',[cycleId]);sid=await addSource(client,'scholarship',String(q.rows[0].scholarship_id),'scholarship',row);}
    const result=await client.query("INSERT INTO catalogue_application_routes(program_id,scholarship_cycle_id,route_type,sequence_number,label,url,required,source_family,education_source_id,scholarship_source_id,route_status,checked_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id",[programId,cycleId,text(row,'route_type'),numericOrNull(text(row,'sequence_number'))||1,text(row,'label'),text(row,'url')||null,parseBoolean(text(row,'required')),family,family==='education'?sid:null,family==='scholarship'?sid:null,text(row,'route_status')||'unknown',text(row,'retrieved_at')||null]);id=String(result.rows[0].id);
  } else if(type==='deadlines'){
    const routeId=await idFor('route_key','routes');const q=await client.query('SELECT source_family,program_id,scholarship_cycle_id FROM catalogue_application_routes WHERE id=$1',[routeId]);const family=q.rows[0].source_family as 'education'|'scholarship';let sid:string;
    if(family==='education')sid=await addSource(client,'education',String(q.rows[0].program_id),'program',row);else{const award=await client.query('SELECT st.scholarship_id FROM scholarship_cycles c JOIN scholarship_tracks st ON st.id=c.track_id WHERE c.id=$1',[q.rows[0].scholarship_cycle_id]);sid=await addSource(client,'scholarship',String(award.rows[0].scholarship_id),'scholarship',row);}
    const result=await client.query("INSERT INTO catalogue_application_deadlines(route_id,deadline_stage,deadline_state,deadline_at,deadline_date,deadline_timezone,local_deadline_text,precision,source_family,education_source_id,scholarship_source_id,verification_status,checked_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'unverified',$12) RETURNING id",[routeId,text(row,'deadline_stage'),text(row,'deadline_state'),text(row,'deadline_at')||null,text(row,'deadline_date')||null,text(row,'deadline_timezone')||null,text(row,'local_deadline_text')||null,text(row,'precision'),family,family==='education'?sid:null,family==='scholarship'?sid:null,text(row,'retrieved_at')||null]);id=String(result.rows[0].id);
  }
  if(!id)throw new Error(`Unsupported bundle file type ${type}`);
  if(parentBundleTypes.has(type)){
    const column:Record<string,string>={institutions:'university_id',programmes:'program_id',scholarships:'scholarship_id',tracks:'scholarship_track_id',cycles:'scholarship_cycle_id',routes:'application_route_id'};
    await client.query(`INSERT INTO catalogue_external_keys(source_system,external_key,${column[type]}) VALUES($1,$2,$3)`,[sourceSystem,txt('external_key'),id]);
  }
  return id;
}

router.post('/dry-run',requireCsrf,asyncRoute(async(req,res)=>{
  const parsed=parseManifest(req.body);
  if(parsed.error)throw badRequest(parsed.error);
  const client=await pool.connect();let batchId='';
  try{
    const seen=new Map<string,Candidate>();
    const seenIdentities=new Map<string,Candidate>();
    for(const c of parsed.candidates){
      const row=c.parsed.raw;
      const ext=text(row,'external_key');
      if(ext&&parentBundleTypes.has(c.parsed.type)){
        const existing=await resolveExternal(client,parsed.sourceSystem,ext,c.parsed.type);
        if(existing){c.status='duplicate';c.parsed.duplicateDetails.push({title:ext,reason:'External key already exists in this source system'});}
        const prior=seen.get(rowKey(parsed.sourceSystem,ext));if(prior){c.status='duplicate';c.parsed.duplicateDetails.push({title:ext,reason:'Duplicate external key in this bundle'});}else seen.set(rowKey(parsed.sourceSystem,ext),c);
      }
      for(const ref of parentKeyFields[c.parsed.type]||[]){const key=text(row,ref.field);if(key&&!await allCandidateOrDbHas(client,parsed.candidates,parsed.sourceSystem,key,ref.type))c.parsed.errors.push(`Parent ${ref.field}=${key} was not found or is not valid`);}
      if(['eligibility','routes'].includes(c.parsed.type)){const target=text(row,'target_type'),key=text(row,'target_key');const expected=target==='program'?'programmes':target==='scholarship_track'?'tracks':'cycles';if(!await allCandidateOrDbHas(client,parsed.candidates,parsed.sourceSystem,key,expected as BundleType))c.parsed.errors.push(`Target ${target} key ${key} was not found or is not valid`);}
      if(c.parsed.type==='deadlines'&&!await allCandidateOrDbHas(client,parsed.candidates,parsed.sourceSystem,text(row,'route_key'),'routes'))c.parsed.errors.push(`Route key ${text(row,'route_key')} was not found or is not valid`);
      if(c.parsed.type==='institutions'){
        const d=await client.query('SELECT id FROM universities WHERE lower(official_name)=lower($1) AND country_code=$2',[text(row,'official_name'),text(row,'country_code').toUpperCase()]);if(d.rowCount){c.status='duplicate';c.parsed.duplicateDetails.push({title:text(row,'official_name'),reason:'Institution name and country already exist'});}
      }
      if(c.parsed.type==='scholarships'){
        const d=await client.query("SELECT id FROM scholarships WHERE lower(title)=lower($1) AND lower(organization)=lower($2) AND coalesce(country_code,'')=coalesce($3,'')",[text(row,'title'),text(row,'organization'),text(row,'country_code')?text(row,'country_code').toUpperCase():null]);if(d.rowCount){c.status='duplicate';c.parsed.duplicateDetails.push({title:text(row,'title'),reason:'Award title, provider and country already exist'});}
      }
      const parentField=c.parsed.type==='programmes'?'institution_key':c.parsed.type==='tracks'?'scholarship_key':c.parsed.type==='cycles'?'track_key':null;
      const titleField=c.parsed.type==='programmes'?'official_title':c.parsed.type==='tracks'?'track_name':c.parsed.type==='cycles'?'cycle_code':null;
      if(parentField&&titleField){
        const keyValue=text(row,parentField),identityParts=[c.parsed.type,keyValue,text(row,titleField).toLocaleLowerCase('en'),c.parsed.type==='programmes'?text(row,'degree_level').toLowerCase():''];
        const signature=identityParts.join('\u0000');
        const earlier=seenIdentities.get(signature);
        if(earlier){c.status='duplicate';c.parsed.duplicateDetails.push({title:text(row,titleField),reason:`Duplicate ${c.parsed.type.slice(0,-1)} identity within this bundle`});}
        else seenIdentities.set(signature,c);
        const parentId=await resolveExternal(client,parsed.sourceSystem,keyValue,c.parsed.type==='programmes'?'institutions':c.parsed.type==='tracks'?'scholarships':'tracks');
        if(parentId){
          const query=c.parsed.type==='programmes'
            ?await client.query('SELECT id FROM academic_programs WHERE university_id=$1 AND lower(official_title)=lower($2) AND lower(degree_level)=lower($3)',[parentId,text(row,'official_title'),text(row,'degree_level')])
            :c.parsed.type==='tracks'
              ?await client.query('SELECT id FROM scholarship_tracks WHERE scholarship_id=$1 AND lower(degree_level)=lower($2) AND lower(track_name)=lower($3)',[parentId,text(row,'degree_level'),text(row,'track_name')])
              :await client.query('SELECT id FROM scholarship_cycles WHERE track_id=$1 AND lower(cycle_code)=lower($2)',[parentId,text(row,'cycle_code')]);
          if(query.rowCount){c.status='duplicate';c.parsed.duplicateDetails.push({title:text(row,titleField),reason:`${c.parsed.type.slice(0,-1)} already exists under this parent`});}
        }
      }
      c.parsed.errors=[...new Set(c.parsed.errors)];if(c.parsed.errors.length)c.status='invalid';
    }
    await client.query('BEGIN');
    const created=await client.query("INSERT INTO catalogue_import_batches(import_type,filename,status,total_rows) VALUES('global_bundle',$1,'dry_run',$2) RETURNING id",[`bundle-${parsed.hash.slice(0,12)}.manifest.json`,parsed.rows.length]);batchId=String(created.rows[0].id);
    await client.query('INSERT INTO catalogue_import_bundles(batch_id,source_system,manifest_sha256,manifest) VALUES($1,$2,$3,$4::jsonb)',[batchId,parsed.sourceSystem,parsed.hash,JSON.stringify({version:1,source_system:parsed.sourceSystem,sha256:parsed.hash,files:parsed.manifest.map(({name,type,sha256,row_count})=>({name,type,sha256,row_count}))})]);
    let order=0;for(const file of parsed.manifest){order++;await client.query('INSERT INTO catalogue_import_bundle_files(batch_id,file_name,file_type,file_order,sha256,row_count) VALUES($1,$2,$3,$4,$5,$6)',[batchId,file.name,file.type,order,file.sha256,file.row_count]);}
    let valid=0,duplicates=0,invalid=0,rowNumber=0;
    for(const c of parsed.candidates){rowNumber++;c.parsed.errors=[...new Set(c.parsed.errors)];if(c.parsed.errors.length)c.status='invalid';if(c.status==='invalid')invalid++;else if(c.status==='duplicate')duplicates++;else valid++;
      await client.query('INSERT INTO catalogue_import_rows(batch_id,row_number,raw_data,normalized_data,status,errors,duplicate_details) VALUES($1,$2,$3::jsonb,$4::jsonb,$5,$6::jsonb,$7::jsonb)',[batchId,rowNumber,JSON.stringify({file:c.parsed.fileName,line:c.parsed.line,...c.parsed.raw}),JSON.stringify({bundle_type:c.parsed.type,source_system:parsed.sourceSystem,external_key:c.externalKey,...c.parsed.raw}),c.status,JSON.stringify(c.parsed.errors),JSON.stringify(c.parsed.duplicateDetails)]);
    }
    await client.query('UPDATE catalogue_import_batches SET status=\'dry_run\',failed_rows=$2,skipped_rows=$3 WHERE id=$1',[batchId,invalid,duplicates]);await client.query('COMMIT');
    res.status(201).json({batchId,manifestSha256:parsed.hash,summary:{total:parsed.rows.length,valid,duplicates,invalid},rows:parsed.candidates.map((c,i)=>({rowNumber:i+1,file:c.parsed.fileName,line:c.parsed.line,type:c.parsed.type,status:c.status,errors:c.parsed.errors,duplicates:c.parsed.duplicateDetails}))});
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}));

router.post('/:id/confirm',requireCsrf,asyncRoute(async(req,res)=>{
  const batchId=requireUuid(Array.isArray(req.params.id)?req.params.id[0]:req.params.id);const client=await pool.connect();let imported=0,skipped=0,failed=0;
  try{
    await client.query('BEGIN');
    const batch=await client.query("UPDATE catalogue_import_batches SET status='importing' WHERE id=$1 AND import_type='global_bundle' AND status='dry_run' RETURNING id,total_rows",[batchId]);if(!batch.rowCount)throw badRequest('This bundle is not awaiting confirmation.');
    const bundle=await client.query('SELECT source_system FROM catalogue_import_bundles WHERE batch_id=$1 FOR UPDATE',[batchId]);if(!bundle.rowCount)throw notFound('Bundle manifest not found.');const sourceSystem=String(bundle.rows[0].source_system);
    const staged=await client.query("SELECT id,row_number,normalized_data,status FROM catalogue_import_rows WHERE batch_id=$1 ORDER BY row_number FOR UPDATE",[batchId]);
    for(const row of staged.rows){
      if(row.status==='invalid'){failed++;continue;}if(row.status==='duplicate'){await client.query("UPDATE catalogue_import_rows SET status='skipped' WHERE id=$1",[row.id]);skipped++;continue;}
      const data=row.normalized_data as Record<string,string>&{bundle_type:BundleType};
      const recordId=await insertBundleRow(client,sourceSystem,data.bundle_type,data);
      await client.query("UPDATE catalogue_import_rows SET status='imported',record_id=$2 WHERE id=$1",[row.id,recordId]);imported++;
    }
    const state=failed||skipped?'partial':'imported';await client.query('UPDATE catalogue_import_batches SET status=$2,imported_rows=$3,skipped_rows=$4,failed_rows=$5,completed_at=now() WHERE id=$1',[batchId,state,imported,skipped,failed]);await client.query('UPDATE catalogue_import_bundles SET confirmed_at=now() WHERE batch_id=$1',[batchId]);
    await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'catalogue.global_bundle.confirmed','catalogue_import_batch',$2,$3::jsonb)",[req.user!.id,batchId,JSON.stringify({imported,skipped,failed,sourceSystem})]);await client.query('COMMIT');res.json({batch:{id:batchId,status:state,importedRows:imported,skippedRows:skipped,failedRows:failed}});
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}));

async function allCandidateOrDbHas(client:PoolClient,candidates:Candidate[],sourceSystem:string,key:string,expected:BundleType):Promise<boolean> {
  const candidate=candidates.find(c=>c.externalKey===key&&c.parsed.sourceSystem===sourceSystem);
  if(candidate)return candidate.parsed.type===expected&&candidate.status==='valid';
  return Boolean(await resolveExternal(client,sourceSystem,key,expected));
}

export default router;
