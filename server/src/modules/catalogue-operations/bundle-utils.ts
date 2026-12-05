import { createHash } from 'node:crypto';
import { isIanaTimeZone, isIsoAlpha2CountryCode, isSupportedCurrencyCode, validDeadlineInstant } from './validation.js';

export const bundleTypes = ['institutions','programmes','scholarships','tracks','cycles','destinations','funding','eligibility','equivalencies','requirements','routes','deadlines'] as const;
export type BundleType = typeof bundleTypes[number];
export type BundleFile = { name: string; type: BundleType; sha256: string; row_count: number; content: string };
export type BundleManifest = { version: 1; source_system: string; files: BundleFile[]; sha256: string };
export type ParsedBundleRow = { fileName: string; type: BundleType; sourceSystem: string; line: number; raw: Record<string,string>; errors: string[]; duplicateDetails: Array<{title:string;reason:string}> };

export const parentBundleTypes = new Set<BundleType>(['institutions','programmes','scholarships','tracks','cycles','routes']);
export const parentOrder: Record<BundleType, number> = { institutions: 0, programmes: 1, scholarships: 1, tracks: 2, cycles: 3, destinations: 3, funding: 4, eligibility: 3, equivalencies: 2, requirements: 2, routes: 4, deadlines: 5 };

export const requiredHeaders: Record<BundleType,string[]> = {
  institutions: ['external_key','official_name','country_code','source_url','source_title','source_type'],
  programmes: ['external_key','institution_key','official_title','degree_level','subject','source_url','source_title','source_type'],
  scholarships: ['external_key','title','organization','degree_level','source_url','source_title','source_type'],
  tracks: ['external_key','scholarship_key','track_name','degree_level','provider_category','award_basis','destination_scope','source_url','source_title','source_type'],
  cycles: ['external_key','track_key','cycle_code','cycle_status','deadline_state','deadline_precision','source_url','source_title','source_type'],
  destinations: ['track_key','country_code','source_url','source_title','source_type'],
  funding: ['cycle_key','component_type','coverage_type','amount_period','source_url','source_title','source_type'],
  eligibility: ['target_type','target_key','rule_type','operator','value_state','source_url','source_title','source_type'],
  equivalencies: ['program_key','country_code','qualification_name','equivalency_state','source_url','source_title','source_type'],
  requirements: ['program_key','requirement_type','label','source_url','source_title','source_type'],
  routes: ['external_key','target_type','target_key','route_type','sequence_number','label','source_url','source_title','source_type'],
  deadlines: ['route_key','deadline_stage','deadline_state','precision','source_url','source_title','source_type'],
};

export function sha256(value: string): string { return createHash('sha256').update(value, 'utf8').digest('hex'); }

export function canonicalManifestHash(manifest: {version:1;source_system:string;files:Array<Pick<BundleFile,'name'|'type'|'sha256'|'row_count'>>}): string {
  return sha256(JSON.stringify({
    version: manifest.version,
    source_system: manifest.source_system,
    files: manifest.files.map(({name,type,sha256,row_count})=>({name,type,sha256,row_count})),
  }));
}

export function parseCsv(content: string): { headers: string[]; rows: string[][]; error?: string } {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i=0;i<content.length;i++) {
    const ch=content[i];
    if (quoted) {
      if (ch==='"' && content[i+1]==='"') { cell+='"'; i++; }
      else if (ch==='"') quoted=false;
      else cell+=ch;
    } else if (ch==='"') {
      if (cell.length) return {headers:[],rows:[],error:`Unexpected quote at character ${i+1}`};
      quoted=true;
    } else if (ch===',') { row.push(cell); cell=''; }
    else if (ch==='\n' || ch==='\r') {
      if (ch==='\r'&&content[i+1]==='\n') i++;
      row.push(cell); cell='';
      if (row.some(x=>x.length)) rows.push(row);
      row=[];
    } else cell+=ch;
  }
  if (quoted) return {headers:[],rows:[],error:'CSV ends inside a quoted field'};
  row.push(cell);
  if (row.some(x=>x.length)) rows.push(row);
  if (!rows.length) return {headers:[],rows:[],error:'CSV file is empty'};
  const headers=rows.shift()!.map((x,i)=>i===0?x.replace(/^\uFEFF/,'').trim():x.trim());
  if (headers.some(x=>!x)) return {headers,rows,error:'CSV header names cannot be blank'};
  if (new Set(headers).size!==headers.length) return {headers,rows,error:'CSV header names must be unique'};
  if (rows.some(r=>r.length!==headers.length)) return {headers,rows,error:'Each CSV data row must have the same number of cells as the header'};
  return {headers,rows};
}

const validUrl=(value:string)=>{try{const u=new URL(value);return u.protocol==='https:'||u.protocol==='http:'}catch{return false}};
const validYear=(value:string)=>/^\d{4}$/.test(value)&&Number(value)>=1900&&Number(value)<=2200;
const validDate=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
const numeric=(value:string)=>value!==''&&Number.isFinite(Number(value));
const textValue=(row:Record<string,string>,key:string)=>row[key]?.trim()||'';

export function validateBundleRow(type:BundleType,row:Record<string,string>):string[] {
  const errors:string[]=[];
  for(const h of requiredHeaders[type]) if(!(row[h]??'').trim()) errors.push(`${h} is required`);
  for(const [key,value] of Object.entries(row)) {
    const v=value.trim(); if(!v) continue;
    if((key.endsWith('_url')||key==='url')&&!validUrl(v)) errors.push(`${key} must be an http or https URL`);
    if(['country_code','country_codes'].includes(key)) {
      const codes=key==='country_codes'?v.split('|').map(x=>x.trim()):[v];
      for(const code of codes) if(!isIsoAlpha2CountryCode(code)) errors.push(`${key} contains invalid ISO 3166-1 alpha-2 code: ${code}`);
    }
    if(['currency','tuition_currency','award_currency'].includes(key)&&!isSupportedCurrencyCode(v)) errors.push(`${key} must be a supported ISO 4217 currency code`);
    if(key.endsWith('_at')&&v&&!Number.isFinite(Date.parse(v))) errors.push(`${key} must be an ISO date or timestamp`);
    if(key.endsWith('_date')&&v&&!validDate(v)) errors.push(`${key} must be a valid YYYY-MM-DD date`);
    if(key==='deadline_timezone'&&v&&!isIanaTimeZone(v)) errors.push('deadline_timezone must be a recognized IANA timezone');
    if(key==='entry_year'&&v&&!validYear(v)) errors.push('entry_year must be a four-digit year');
    if(['amount','coverage_percent','minimum_grade_value','value_number','tuition_amount'].includes(key)&&v&&!numeric(v)) errors.push(`${key} must be numeric`);
    if(['amount','tuition_amount','minimum_grade_value','value_number'].includes(key)&&v&&Number(v)<0) errors.push(`${key} cannot be negative`);
    if(key==='coverage_percent'&&v&&(Number(v)<0||Number(v)>100)) errors.push('coverage_percent must be between 0 and 100');
    if(key==='source_type'&&!['official','secondary'].includes(v.toLowerCase())) errors.push('source_type must be official or secondary');
    if(key==='automation_permitted'&&!['yes','no','conditional','unknown'].includes(v.toLowerCase())) errors.push('automation_permitted must be yes, no, conditional or unknown');
    if(key==='required'&&v&&!['true','false','yes','no'].includes(v.toLowerCase())) errors.push('required must be true or false');
  }
  if(Boolean(row.amount)!==Boolean(row.currency)) errors.push('amount and currency must both be supplied or both be blank');
  if(type==='destinations'&&row.country_code&&!isIsoAlpha2CountryCode(row.country_code)) errors.push('destination must be a valid ISO 3166-1 alpha-2 code');
  if(type==='eligibility'&&row.country_codes) {
    const treatment=(row.country_treatment||'included').toLowerCase();
    if(!['included','excluded'].includes(treatment)) errors.push('country_treatment must be included or excluded');
  }
  const enums:Partial<Record<BundleType,Record<string,string[]>>>={
    tracks:{degree_level:['undergraduate','masters','doctorate','one_tier','postdoctoral','other','unknown'],provider_category:['government','bilateral','university','intergovernmental','foundation','private','regional','other','unknown'],award_basis:['merit','need','need_merit','research','tuition_waiver','other','unknown'],destination_scope:['worldwide','selected','unknown']},
    cycles:{cycle_status:['announced','upcoming','open','closed','cancelled','unknown'],deadline_state:['published','unannounced','rolling','unknown'],deadline_precision:['date','datetime','unknown']},
    funding:{component_type:['tuition','stipend','accommodation','insurance','travel','books','application_fee','visa','research','other','unknown'],coverage_type:['full','partial','fixed_amount','percentage','reimbursement','in_kind','other','unknown'],amount_period:['one_time','month','year','semester','program','other','unknown']},
    eligibility:{rule_type:['citizenship','residency','degree_level','age','qualification','minimum_grade','subject','language','work_experience','financial_need','nomination','other','unknown'],operator:['equals','one_of','none_of','at_least','at_most','between','contains','required','not_required','unknown'],value_state:['known','unknown','unannounced','not_applicable']},
    equivalencies:{equivalency_state:['accepted','conditional','not_accepted','individual_assessment','unknown']},
    requirements:{requirement_type:['required','optional','recommended','not_applicable','unknown']},
    routes:{route_type:['direct','central_portal','embassy','nomination','school_nomination','university_nomination','other','unknown'],route_status:['active','inactive','unknown']},
    deadlines:{deadline_stage:['applicant','school_nomination','institution','national_nominator','embassy','interview','document','other','unknown'],deadline_state:['published','unannounced','rolling','closed','cancelled','unknown'],precision:['date','datetime','rolling','unknown']},
  };
  for(const [key,values] of Object.entries(enums[type]||{})){const v=(row[key]||'').trim();if(v&&!values.includes(v))errors.push(`${key} has unsupported value ${v}`);}
  if(type==='eligibility'&&row.value_json?.trim()){try{JSON.parse(row.value_json);}catch{errors.push('value_json must contain valid JSON');}}
  if(type==='cycles') {
    const state=row.deadline_state;
    const precision=row.deadline_precision;
    const hasDate=Boolean(row.application_closes_date), hasTime=Boolean(row.application_closes_at);
    if(state==='published'&&((precision==='date'&&!hasDate)|| (precision==='datetime'&&!hasTime) || (precision!=='date'&&precision!=='datetime') || (hasDate&&hasTime))) errors.push('published cycle needs exactly one closing date value matching deadline_precision');
    if(state!=='published'&&(hasDate||hasTime)) errors.push('unknown/unannounced cycle dates must not include a closing date');
    if(row.deadline_timezone&&!isIanaTimeZone(row.deadline_timezone)) errors.push('deadline_timezone must be a recognized IANA timezone');
    if(hasTime&&row.deadline_timezone&&!validDeadlineInstant(row.application_closes_at,row.deadline_timezone)) errors.push('application_closes_at must be an ISO timestamp with a valid IANA timezone');
    if(textValue(row,'application_opens_at')&&(!row.deadline_timezone||!validDeadlineInstant(row.application_opens_at,row.deadline_timezone))) errors.push('application_opens_at requires an ISO timestamp and valid IANA timezone');
    if(hasTime&&!row.deadline_timezone) errors.push('application_closes_at requires the source IANA timezone');
  }
  if(type==='deadlines') {
    const state=row.deadline_state, precision=row.precision;
    const hasDate=Boolean(row.deadline_date), hasTime=Boolean(row.deadline_at);
    if(['published','closed'].includes(state)&&((precision==='date'&&!hasDate)||(precision==='datetime'&&!hasTime)||(precision!=='date'&&precision!=='datetime')||(hasDate&&hasTime))) errors.push('published/closed deadline needs exactly one date value matching precision');
    if(!['published','closed'].includes(state)&&(hasDate||hasTime)) errors.push('unknown/rolling deadline state must not include a date value');
    if(hasTime&&(!row.deadline_timezone||!validDeadlineInstant(row.deadline_at,row.deadline_timezone))) errors.push('datetime deadline requires a valid IANA timezone and ISO timestamp');
    if(row.deadline_timezone&&!isIanaTimeZone(row.deadline_timezone)) errors.push('deadline_timezone must be a recognized IANA timezone');
  }
  return [...new Set(errors)];
}
