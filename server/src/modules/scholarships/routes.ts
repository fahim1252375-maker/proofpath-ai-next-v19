import { Router } from 'express';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../db/index.js';
import { requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, notFound, query, requireUuid } from '../../lib.js';

const router=Router();
const adminRouter=Router();
const requirement=z.object({type:z.enum(['required','optional','recommended','unknown']),label:z.string().trim().min(2).max(180),valueText:z.string().trim().max(500).nullable().optional(),valueNumber:z.number().finite().nullable().optional(),unit:z.string().trim().max(40).nullable().optional(),entryYear:z.number().int().min(2000).max(2100).nullable().optional()});
const source=z.object({sourceUrl:z.string().url(),sourceTitle:z.string().trim().min(2).max(240),officialOrganization:z.string().trim().max(180).nullable().optional(),sourceType:z.enum(['official','secondary']),reviewNotes:z.string().trim().min(10).max(2000)});

router.get('/',asyncRoute(async(req,res)=>{
 const q=typeof req.query.q==='string'?req.query.q.trim().slice(0,120):'';
 const country=typeof req.query.country==='string'?req.query.country.trim().toUpperCase().slice(0,2):'';
 const degree=typeof req.query.degree==='string'?req.query.degree.trim().slice(0,80):'';
 const subject=typeof req.query.subject==='string'?req.query.subject.trim().slice(0,100):'';
 const sort=typeof req.query.sort==='string'&&['deadline','title'].includes(req.query.sort)?req.query.sort:'deadline';
 const limit=Math.max(1,Math.min(50,Number(req.query.limit)||24));const offset=Math.max(0,Math.min(100000,Number(req.query.offset)||0));
 const rows=await query`SELECT s.id,s.title,s.organization,s.country_code,s.degree_level,s.subject,s.summary,s.funding_coverage,s.award_amount,s.award_currency,s.duration_months,s.deadline,s.application_url,s.entry_year,s.verification_status,s.published_at FROM scholarships s WHERE s.status='published' AND (s.deadline IS NULL OR s.deadline>=current_date) AND (${q}='' OR (s.title ILIKE ${`%${q}%`} OR s.organization ILIKE ${`%${q}%`} OR coalesce(s.subject,'') ILIKE ${`%${q}%`})) AND (${country}='' OR s.country_code=${country}) AND (${degree}='' OR s.degree_level=${degree}) AND (${subject}='' OR coalesce(s.subject,'') ILIKE ${`%${subject}%`}) ORDER BY CASE WHEN ${sort}='title' THEN lower(s.title) END ASC NULLS LAST,CASE WHEN ${sort}='deadline' THEN s.deadline END ASC NULLS LAST,lower(s.title) ASC LIMIT ${limit} OFFSET ${offset}`;
 res.json({scholarships:rows,limit,offset});
}));
router.get('/:id',asyncRoute(async(req,res)=>{
 const id=requireUuid(req.params.id);const rows=await query`SELECT s.id,s.title,s.organization,s.country_code,s.degree_level,s.subject,s.summary,s.funding_coverage,s.award_amount,s.award_currency,s.duration_months,s.deadline,s.application_url,s.entry_year,s.verification_status,s.published_at FROM scholarships s WHERE s.id=${id} AND s.status='published' AND (s.deadline IS NULL OR s.deadline>=current_date)`;
 if(!rows.length)throw notFound('Scholarship record not found');
 const [requirements,sources,evidence]=await Promise.all([
  query`SELECT id,requirement_type,label,value_text,value_number,unit,entry_year,verification_status FROM scholarship_requirements WHERE scholarship_id=${id} ORDER BY entry_year DESC NULLS LAST,label`,
  query`SELECT id,url,title,official_organization,source_type,freshness_status,checked_at FROM scholarship_sources WHERE scholarship_id=${id} ORDER BY created_at DESC`,
  query`SELECT e.id,e.field_name,e.field_value,e.entry_year,e.verification_status,e.checked_at,s.title AS source_title,s.url AS source_url FROM scholarship_field_evidence e JOIN scholarship_sources s ON s.id=e.source_id WHERE e.scholarship_id=${id} ORDER BY e.field_name`
 ]);
 res.json({scholarship:rows[0],requirements,sources,evidence});
}));

adminRouter.get('/queue',asyncRoute(async(_req,res)=>{
 const rows=await query`SELECT s.id,s.title,s.organization,s.country_code,s.degree_level,s.subject,s.status,s.verification_status,s.created_at,src.url AS source_url,src.title AS source_title,src.official_organization,src.source_type,src.review_notes FROM scholarships s LEFT JOIN scholarship_sources src ON src.scholarship_id=s.id WHERE s.status='in_review' ORDER BY s.created_at ASC LIMIT 100`;
 res.json({scholarships:rows});
}));
const createSchema=z.object({title:z.string().trim().min(3).max(240),organization:z.string().trim().min(2).max(200),countryCode:z.string().regex(/^[a-zA-Z]{2}$/).transform(v=>v.toUpperCase()).nullable().optional(),degreeLevel:z.string().trim().min(2).max(80),subject:z.string().trim().max(120).nullable().optional(),summary:z.string().trim().max(4000).default(''),fundingCoverage:z.string().trim().max(1000).nullable().optional(),awardAmount:z.number().finite().nonnegative().nullable().optional(),awardCurrency:z.string().regex(/^[A-Z]{3}$/).nullable().optional(),durationMonths:z.number().int().positive().max(120).nullable().optional(),deadline:z.string().date().nullable().optional(),applicationUrl:z.string().url().nullable().optional(),entryYear:z.number().int().min(2000).max(2100).nullable().optional(),requirements:z.array(requirement).max(40).default([]),...source.shape});
adminRouter.post('/',requireCsrf,asyncRoute(async(req,res)=>{
 const parsed=createSchema.safeParse(req.body);if(!parsed.success)throw badRequest('Provide the scholarship details, attached source and review notes.');const x=parsed.data;
 if((x.awardAmount==null)!==(x.awardCurrency==null))throw badRequest('Enter both award amount and currency, or leave both blank.');
 const duplicate=await query`SELECT id,title,organization,country_code,status FROM scholarships WHERE lower(title)=lower(${x.title}) AND lower(organization)=lower(${x.organization}) AND coalesce(country_code,'')=coalesce(${x.countryCode??null},'') AND status<>'rejected' LIMIT 1`;
 if(duplicate.length)throw Object.assign(new Error('A matching scholarship record already exists. Review the existing record before adding another.'),{status:409});
 const id=await db.transaction(async tx=>{
  const inserted=await tx.execute(sql`INSERT INTO scholarships(title,organization,country_code,degree_level,subject,summary,funding_coverage,award_amount,award_currency,duration_months,deadline,application_url,entry_year,created_by,status,verification_status) VALUES(${x.title},${x.organization},${x.countryCode??null},${x.degreeLevel},${x.subject??null},${x.summary},${x.fundingCoverage??null},${x.awardAmount??null},${x.awardCurrency??null},${x.durationMonths??null},${x.deadline??null},${x.applicationUrl??null},${x.entryYear??null},${req.user!.id},'in_review','unverified') RETURNING id`);
  const scholarshipId=String(inserted.rows[0].id);
  const src=await tx.execute(sql`INSERT INTO scholarship_sources(scholarship_id,url,title,official_organization,source_type,freshness_status,review_notes) VALUES(${scholarshipId},${x.sourceUrl},${x.sourceTitle},${x.officialOrganization??null},${x.sourceType},'unverified',${x.reviewNotes}) RETURNING id`);const sourceId=String(src.rows[0].id);
  const evidence:Array<[string,string]>=[['title',x.title],['organization',x.organization],['degree_level',x.degreeLevel],['country_code',x.countryCode??''],['subject',x.subject??''],['funding_coverage',x.fundingCoverage??''],['award',x.awardAmount==null?'':`${x.awardAmount} ${x.awardCurrency}`],['deadline',x.deadline??''],['application_url',x.applicationUrl??'']];
  for(const [field,value] of evidence)if(value)await tx.execute(sql`INSERT INTO scholarship_field_evidence(scholarship_id,source_id,field_name,field_value,entry_year,verification_status) VALUES(${scholarshipId},${sourceId},${field},${value},${x.entryYear??null},'unverified')`);
  for(const r of x.requirements)await tx.execute(sql`INSERT INTO scholarship_requirements(scholarship_id,source_id,requirement_type,label,value_text,value_number,unit,entry_year,verification_status) VALUES(${scholarshipId},${sourceId},${r.type},${r.label},${r.valueText??null},${r.valueNumber??null},${r.unit??null},${r.entryYear??x.entryYear??null},'unverified')`);
  await tx.execute(sql`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},'scholarship.created','scholarship',${scholarshipId},${JSON.stringify({status:'in_review'})}::jsonb)`);return scholarshipId;
 });
 res.status(201).json({scholarship:{id,status:'in_review'}});
}));
const reviewSchema=z.object({decision:z.enum(['approved','rejected','needs_changes']),notes:z.string().trim().min(10).max(2000)});
adminRouter.post('/:id/review',requireCsrf,asyncRoute(async(req,res)=>{
 const id=requireUuid(req.params.id);const parsed=reviewSchema.safeParse(req.body);if(!parsed.success)throw badRequest('Provide a review decision and documented notes.');const x=parsed.data;const sources=await query`SELECT id,source_type FROM scholarship_sources WHERE scholarship_id=${id}`;if(!sources.length)throw badRequest('A scholarship cannot be reviewed without an attached source.');
 const status=x.decision==='approved'?'published':x.decision==='rejected'?'rejected':'in_review';const verification=x.decision!=='approved'?'unverified':sources.some(s=>s.source_type==='official')?'officially_verified':'secondary_source';
 const updated=await db.transaction(async tx=>{const row=await tx.execute(sql`UPDATE scholarships SET status=${status},verification_status=${verification},published_at=${status==='published'?new Date().toISOString():null},updated_at=now() WHERE id=${id} RETURNING id,status,verification_status`);if(!row.rows.length)return null;for(const src of sources)await tx.execute(sql`UPDATE scholarship_sources SET freshness_status=${src.source_type==='official'&&x.decision==='approved'?'officially_verified':x.decision==='approved'?'secondary_source':'unverified'},checked_at=${x.decision==='approved'?new Date().toISOString():null} WHERE id=${src.id}`);await tx.execute(sql`UPDATE scholarship_field_evidence SET verification_status=${verification},checked_at=${x.decision==='approved'?new Date().toISOString():null} WHERE scholarship_id=${id}`);await tx.execute(sql`UPDATE scholarship_requirements SET verification_status=${verification} WHERE scholarship_id=${id}`);await tx.execute(sql`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},'scholarship.reviewed','scholarship',${id},${JSON.stringify({decision:x.decision,notes:x.notes})}::jsonb)`);return row.rows[0];});
 if(!updated)throw notFound('Scholarship record not found');await db.execute(sql`UPDATE catalogue_record_revisions SET state=${updated.status==='published'?'published':updated.status==='rejected'?'rejected':'in_review'},reviewed_by=${req.user!.id},review_notes=${x.notes},reviewed_at=now() WHERE record_type='scholarships' AND record_id=${id} AND state='in_review'`);res.json({scholarship:updated});
}));

export default router;
export { adminRouter as adminScholarshipRouter };
