import { createHash } from 'node:crypto';
import { catalogueFields, cataloguePublicFields, type CatalogueType } from './fields.js';
import type { Queryable } from './supporting-facts.js';

/** Return only current official snapshots and exact, human-reviewed claims. */
export async function publicCatalogueEvidence(db: Queryable, type: CatalogueType, id: string) {
  const scholarship=type==='scholarships';
  const sourceTable=scholarship?'scholarship_sources':'university_sources';
  const evidenceTable=scholarship?'scholarship_field_evidence':'education_field_evidence';
  const parent=scholarship?'scholarship_id':type==='programs'?'program_id':'university_id';
  const reviewParent=scholarship?'scholarship_source_id':'education_source_id';
  const [record,rawSources,rawEvidence,decisions]=await Promise.all([
    db.query(`SELECT * FROM ${type==='programs'?'academic_programs':type} WHERE id=$1`,[id]),
    db.query(`SELECT s.id,s.url,s.title,s.official_organization,s.source_type,s.source_use_classification,s.freshness_status,s.checked_at,s.next_review_at,
      r.id AS review_id,r.outcome,r.checked_at AS review_at,r.next_review_at AS review_next_at,r.snapshot_sha256,
      a.sha256,a.snapshot_bytes,a.created_at AS captured_at
      FROM ${sourceTable} s LEFT JOIN LATERAL (SELECT * FROM catalogue_source_reviews WHERE ${reviewParent}=s.id ORDER BY checked_at DESC,id DESC LIMIT 1) r ON true
      LEFT JOIN catalogue_source_review_snapshots a ON a.source_review_id=r.id WHERE s.${parent}=$1`,[id]),
    db.query(`SELECT id,source_id,field_name,field_value,entry_year,verification_status,checked_at FROM ${evidenceTable} WHERE ${parent}=$1`,[id]),
    db.query("SELECT DISTINCT ON (reference_type,reference_id) decision_type,evidence_sha256,audit_metadata FROM reviewer_decision_ledger WHERE entity_id=$1 AND reference_type='claim' ORDER BY reference_type,reference_id,created_at DESC,id DESC",[id]),
  ]);
  const now=Date.now(), current=new Map<string,any>();
  for(const s of rawSources.rows){
    const checked=new Date(s.checked_at).getTime();
    if(s.source_type!=='official'||s.source_use_classification==='prohibited'||s.freshness_status!=='officially_verified'||!s.snapshot_bytes||s.outcome!=='verified'
      ||!Number.isFinite(checked)||checked>now||checked<now-365*86400000||(s.next_review_at&&new Date(s.next_review_at).getTime()<=now)
      ||s.snapshot_sha256!==s.sha256||createHash('sha256').update(Buffer.from(s.snapshot_bytes)).digest('hex')!==s.sha256)continue;
    current.set(s.id,s);
  }
  const values=new Map(cataloguePublicFields(type,record.rows[0]??{}).map(f=>[f.fieldName,f.fieldValue]));
  const approvals=new Map<string,any>();
  for(const d of decisions.rows){
    const m=d.audit_metadata??{},s=current.get(String(m.sourceId??''));
    if(d.decision_type!=='APPROVE_CLAIM'||!s||m.sourceReviewId!==s.review_id||d.evidence_sha256!==s.sha256)continue;
    if(catalogueFields[type].supplemental.includes(m.fieldName)&&typeof m.fieldValue==='string')values.set(m.fieldName,m.fieldValue);
    if(values.get(m.fieldName)===m.fieldValue)approvals.set(m.fieldName,{sourceId:s.id,value:m.fieldValue});
  }
  const sources=[...current.values()].map(s=>({id:s.id,url:s.url,title:s.title,official_organization:s.official_organization,
    source_type:s.source_type,freshness_status:s.freshness_status,checked_at:s.checked_at,latest_review_outcome:s.outcome,
    latest_review_at:s.review_at,next_review_at:s.review_next_at,review_snapshot_sha256:s.sha256,
    latest_snapshot_sha256:s.sha256,snapshot_captured_at:s.captured_at}));
  const evidence=rawEvidence.rows.flatMap(e=>{
    const s=current.get(e.source_id),approval=approvals.get(e.field_name);
    if(!s||e.verification_status!=='officially_verified'||!e.checked_at||approval?.sourceId!==s.id||approval.value!==e.field_value) return [];
    return [{...e,source_title:s.title,source_url:s.url,source_organization:s.official_organization,source_type:s.source_type,source_freshness_status:s.freshness_status}];
  });
  return {sources,evidence};
}
