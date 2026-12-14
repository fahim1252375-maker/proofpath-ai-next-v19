import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../../db/index.js';
import { requireAdmin, requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, notFound, requireUuid } from '../../lib.js';

const studentRouter=Router();
const adminRouter=Router();
const sourceFields='id,country_code,source_title,official_organization,source_url,guidance_summary,source_checked_at,next_review_at,published_at,updated_at';
function httpsSource(value:string){try{const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password)throw new Error();url.search='';url.hash='';return url.toString();}catch{throw badRequest('Use an official HTTPS source URL without embedded credentials.');}}
function conflict(message:string){return Object.assign(new Error(message),{status:409});}

studentRouter.use(requireAuth);
studentRouter.use((_req,res,next)=>{res.setHeader('cache-control','private, no-store');next();});
studentRouter.get('/:countryCode',asyncRoute(async(req,res)=>{
 const country=String(req.params.countryCode).toUpperCase();if(!/^[A-Z]{2}$/.test(country))throw badRequest('Provide a two-letter destination country code.');
 const result=await pool.query(`SELECT ${sourceFields} FROM country_visa_guidance_sources WHERE country_code=$1 AND status='published' AND next_review_at>now() ORDER BY source_title,id LIMIT 50`,[country]);
 res.json({countryCode:country,available:result.rows.length>0,sources:result.rows,policy:'Informational summary reviewed against the linked official source. Requirements can change; confirm details with the current government authority. This is not legal advice or an immigration decision.',emptyState:result.rows.length?null:'No current reviewed visa guidance is available for this country.'});
}));

adminRouter.use(requireAuth,requireAdmin);
adminRouter.use((_req,res,next)=>{res.setHeader('cache-control','private, no-store');next();});
adminRouter.get('/',asyncRoute(async(req,res)=>{
 const parsed=z.object({status:z.enum(['draft','published','archived','review_due']).default('draft'),limit:z.coerce.number().int().min(1).max(100).default(50),offset:z.coerce.number().int().min(0).max(10000).default(0)}).safeParse(req.query);if(!parsed.success)throw badRequest('Choose a valid source status and page.');const {status,limit,offset}=parsed.data;
 const predicate=status==='review_due'?"status='published' AND next_review_at<=now()":'status=$1';const values=status==='review_due'?[limit,offset]:[status,limit,offset];const limitParam=status==='review_due'?'$1':'$2',offsetParam=status==='review_due'?'$2':'$3';
 const [rows,total]=await Promise.all([pool.query(`SELECT ${sourceFields},status,created_by,reviewed_by,reviewer_note FROM country_visa_guidance_sources WHERE ${predicate} ORDER BY country_code,source_title,id LIMIT ${limitParam} OFFSET ${offsetParam}`,values),pool.query(`SELECT count(*)::int AS total FROM country_visa_guidance_sources WHERE ${predicate}`,status==='review_due'?[]:[status])]);
 res.json({sources:rows.rows,total:total.rows[0].total,limit,offset});
}));

adminRouter.post('/',requireCsrf,asyncRoute(async(req,res)=>{
 const parsed=z.object({countryCode:z.string().trim().regex(/^[A-Za-z]{2}$/).transform(v=>v.toUpperCase()),sourceTitle:z.string().trim().min(2).max(240),officialOrganization:z.string().trim().min(2).max(180),sourceUrl:z.string().url().max(2048),guidanceSummary:z.string().trim().min(80).max(4000)}).strict().safeParse(req.body);if(!parsed.success)throw badRequest('Provide country, official organization, HTTPS source, title and a reviewable guidance summary.');const p=parsed.data,sourceUrl=httpsSource(p.sourceUrl);
 const client=await pool.connect();try{await client.query('BEGIN');const inserted=await client.query(`INSERT INTO country_visa_guidance_sources(country_code,source_title,official_organization,source_url,guidance_summary,created_by) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(country_code,source_url) DO NOTHING RETURNING ${sourceFields},status`,[p.countryCode,p.sourceTitle,p.officialOrganization,sourceUrl,p.guidanceSummary,req.user!.id]);if(!inserted.rowCount)throw conflict('A source record already exists for this country and URL.');const row=inserted.rows[0];await client.query("INSERT INTO country_visa_guidance_events(source_id,actor_id,event_type,to_status,summary) VALUES($1,$2,'candidate_created','draft','Candidate submitted for independent review.')",[row.id,req.user!.id]);await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'visa_guidance.candidate_created','country_visa_guidance_source',$2,$3::jsonb)",[req.user!.id,row.id,JSON.stringify({countryCode:p.countryCode})]);await client.query('COMMIT');res.status(201).json({source:row,status:'draft',published:false});}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}));

adminRouter.post('/:id/publish',requireCsrf,asyncRoute(async(req,res)=>{
 const id=requireUuid(req.params.id);const parsed=z.object({reviewerNote:z.string().trim().min(20).max(2000),nextReviewAt:z.string().datetime().optional()}).strict().safeParse(req.body);if(!parsed.success)throw badRequest('Provide reviewer notes and an optional future review date.');const nextReviewAt=parsed.data.nextReviewAt?new Date(parsed.data.nextReviewAt):new Date(Date.now()+90*86_400_000);if(nextReviewAt.getTime()<=Date.now()||nextReviewAt.getTime()>Date.now()+366*86_400_000)throw badRequest('Set the next source review within the next 366 days.');
 const client=await pool.connect();try{await client.query('BEGIN');const current=await client.query('SELECT id,country_code,status,created_by FROM country_visa_guidance_sources WHERE id=$1 FOR UPDATE',[id]);if(!current.rowCount)throw notFound('Visa guidance source not found.');if(current.rows[0].status!=='draft')throw conflict('Only a draft source can be published.');if(current.rows[0].created_by===req.user!.id)throw Object.assign(new Error('A different administrator must review and publish this source.'),{status:403});const updated=await client.query(`UPDATE country_visa_guidance_sources SET status='published',reviewed_by=$2,reviewer_note=$3,source_checked_at=now(),next_review_at=$4,published_at=now(),updated_at=now() WHERE id=$1 RETURNING ${sourceFields},status`,[id,req.user!.id,parsed.data.reviewerNote,nextReviewAt]);await client.query("INSERT INTO country_visa_guidance_events(source_id,actor_id,event_type,from_status,to_status,summary) VALUES($1,$2,'published','draft','published',$3)",[id,req.user!.id,parsed.data.reviewerNote]);await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'visa_guidance.source_published','country_visa_guidance_source',$2,$3::jsonb)",[req.user!.id,id,JSON.stringify({countryCode:current.rows[0].country_code,nextReviewAt})]);await client.query('COMMIT');res.json({source:updated.rows[0],published:true,reviewedByDifferentAdministrator:true});}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}));

adminRouter.post('/:id/archive',requireCsrf,asyncRoute(async(req,res)=>{
 const id=requireUuid(req.params.id);const parsed=z.object({reviewerNote:z.string().trim().min(10).max(1000)}).strict().safeParse(req.body);if(!parsed.success)throw badRequest('Provide a reason for archiving this source.');const client=await pool.connect();try{await client.query('BEGIN');const current=await client.query('SELECT status,country_code FROM country_visa_guidance_sources WHERE id=$1 FOR UPDATE',[id]);if(!current.rowCount)throw notFound('Visa guidance source not found.');if(current.rows[0].status==='archived')throw conflict('This source is already archived.');await client.query("UPDATE country_visa_guidance_sources SET status='archived',reviewed_by=$2,reviewer_note=$3,updated_at=now() WHERE id=$1",[id,req.user!.id,parsed.data.reviewerNote]);await client.query("INSERT INTO country_visa_guidance_events(source_id,actor_id,event_type,from_status,to_status,summary) VALUES($1,$2,'archived',$3,'archived',$4)",[id,req.user!.id,current.rows[0].status,parsed.data.reviewerNote]);await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'visa_guidance.source_archived','country_visa_guidance_source',$2,$3::jsonb)",[req.user!.id,id,JSON.stringify({countryCode:current.rows[0].country_code})]);await client.query('COMMIT');res.json({id,status:'archived'});}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}));

export { adminRouter as adminVisaGuidanceRouter };
export default studentRouter;
