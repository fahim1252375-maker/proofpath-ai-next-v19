import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { pool } from '../../../db/index.js';
import { requireAdmin, requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, forbidden, notFound, requireUuid } from '../../lib.js';

const router=Router();
router.use(requireAuth);
router.use((_req,res,next)=>{res.setHeader('cache-control','private, no-store');next();});
export const adminInstitutionVerificationRouter=Router();
adminInstitutionVerificationRouter.use(requireAuth,requireAdmin);
adminInstitutionVerificationRouter.use((_req,res,next)=>{res.setHeader('cache-control','private, no-store');next();});

const writeLimit=rateLimit({windowMs:15*60_000,limit:80,standardHeaders:true,legacyHeaders:false});
const programmeLifecycles=['draft','accepting_enquiries','closed'] as const;
const enquiryStatuses=['new','responded','qualified','application_started','closed','withdrawn'] as const;
const applicationStatuses=['received','screening','offer_made','accepted','declined','enrolled','withdrawn'] as const;
const contactPermissions=['unconfirmed','requested_contact','do_not_contact'] as const;
const roles=['owner','manager','counsellor','analyst','student'] as const;
type WorkspaceRole=typeof roles[number];
type Access={workspaceId:string;workspaceType:'agency'|'institution';role:WorkspaceRole};
type Queryable={query:(text:string,values?:any[])=>Promise<any>};

async function workspaceAccess(workspaceId:string,userId:string,runner:Queryable=pool,lock=false):Promise<Access>{
 const result=await runner.query(`SELECT w.id AS workspace_id,w.workspace_type,m.role FROM customer_workspaces w JOIN workspace_memberships m ON m.workspace_id=w.id WHERE w.id=$1 AND w.status='active' AND m.user_id=$2 AND m.status='active' ${lock?'FOR UPDATE OF w,m':''}`,[workspaceId,userId]);
 if(!result.rowCount)throw notFound('Workspace not found.');
 return {workspaceId:result.rows[0].workspace_id,workspaceType:result.rows[0].workspace_type,role:result.rows[0].role};
}
function requireInstitution(access:Access){if(access.workspaceType!=='institution')throw forbidden('Institution operations are available only in institution workspaces.');}
function requireOperationalRole(access:Access){if(!['owner','manager','counsellor'].includes(access.role))throw forbidden('This workspace role cannot access individual institution records.');}
function requireManager(access:Access){if(!['owner','manager'].includes(access.role))throw forbidden('Workspace owner or manager role required.');}
function requireStudent(access:Access){if(access.role!=='student')throw forbidden('Only an active student member can use the institution enquiry portal.');}
async function inTransaction<T>(workspaceId:string,userId:string,work:(client:PoolClient,access:Access)=>Promise<T>):Promise<T>{
 const client=await pool.connect();
 try{await client.query('BEGIN');const access=await workspaceAccess(workspaceId,userId,client,true);requireInstitution(access);const result=await work(client,access);await client.query('COMMIT');return result;}
 catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}
async function recordEvent(client:PoolClient,workspaceId:string,actorId:string,eventType:string,targetType:string,targetId:string,metadata:Record<string,unknown>={}){
 await client.query('INSERT INTO workspace_events(workspace_id,actor_id,event_type,target_type,target_id,metadata) VALUES($1,$2,$3,$4,$5,$6::jsonb)',[workspaceId,actorId,eventType,targetType,targetId,JSON.stringify(metadata)]);
}
function httpsReference(value:string){try{const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password)throw new Error();url.search='';url.hash='';return url.toString();}catch{throw badRequest('Use an HTTPS institution source without embedded credentials.');}}
const verificationFields=`id,workspace_id,institution_legal_name,country_code,official_website_url,evidence_source_url,registration_reference,status,submitted_by,submitted_at,reviewed_by,reviewed_at,reviewer_note,reviewed_source_url,created_at,updated_at`;
const ownerVerificationFields=`id,workspace_id,institution_legal_name,country_code,official_website_url,evidence_source_url,registration_reference,status,submitted_at,reviewed_at,reviewed_source_url,created_at,updated_at`;

router.get('/:workspaceId/institution/verification',asyncRoute(async(req,res)=>{
 const workspaceId=requireUuid(req.params.workspaceId);const access=await workspaceAccess(workspaceId,req.user!.id);requireInstitution(access);
 if(access.role!=='owner')throw forbidden('Only the institution workspace owner can view identity verification details.');
 const [verification,history]=await Promise.all([
  pool.query(`SELECT ${ownerVerificationFields} FROM workspace_institution_verifications WHERE workspace_id=$1`,[workspaceId]),
  pool.query('SELECT event_type,from_status,to_status,created_at FROM workspace_institution_verification_events WHERE workspace_id=$1 ORDER BY created_at,id',[workspaceId]),
 ]);
 const item=verification.rows[0]??null;
 res.json({verification:item,history:history.rows,organizationVerified:item?.status==='verified',verificationMethod:'authorized_human_review_of_official_sources'});
}));

router.put('/:workspaceId/institution/verification',writeLimit,requireCsrf,asyncRoute(async(req,res)=>{
 const workspaceId=requireUuid(req.params.workspaceId);
 const parsed=z.object({institutionLegalName:z.string().trim().min(2).max(200),countryCode:z.string().trim().regex(/^[A-Za-z]{2}$/).transform(v=>v.toUpperCase()),officialWebsiteUrl:z.string().url().max(500),evidenceSourceUrl:z.string().url().max(500),registrationReference:z.string().trim().max(160).nullable().optional()}).strict().safeParse(req.body);
 if(!parsed.success)throw badRequest('Provide the institution legal name, country and official HTTPS source references.');
 const website=httpsReference(parsed.data.officialWebsiteUrl),evidence=httpsReference(parsed.data.evidenceSourceUrl);
 const result=await inTransaction(workspaceId,req.user!.id,async(client,access)=>{
  if(access.role!=='owner')throw forbidden('Only the institution workspace owner can submit identity verification details.');
  const current=await client.query('SELECT id,status FROM workspace_institution_verifications WHERE workspace_id=$1 FOR UPDATE',[workspaceId]);
  if(current.rowCount&&current.rows[0].status==='verified')throw Object.assign(new Error('This institution has already been verified. Contact an administrator if the verification needs correction.'),{status:409});
  const inserted=await client.query(`INSERT INTO workspace_institution_verifications(workspace_id,institution_legal_name,country_code,official_website_url,evidence_source_url,registration_reference,status,submitted_by,submitted_at,reviewed_by,reviewed_at,reviewer_note,reviewed_source_url,updated_at)
    VALUES($1,$2,$3,$4,$5,$6,'pending',$7,now(),NULL,NULL,NULL,NULL,now())
    ON CONFLICT(workspace_id) DO UPDATE SET institution_legal_name=EXCLUDED.institution_legal_name,country_code=EXCLUDED.country_code,official_website_url=EXCLUDED.official_website_url,evidence_source_url=EXCLUDED.evidence_source_url,registration_reference=EXCLUDED.registration_reference,status='pending',submitted_by=EXCLUDED.submitted_by,submitted_at=now(),reviewed_by=NULL,reviewed_at=NULL,reviewer_note=NULL,reviewed_source_url=NULL,updated_at=now()
    RETURNING ${verificationFields}`,[workspaceId,parsed.data.institutionLegalName,parsed.data.countryCode,website,evidence,parsed.data.registrationReference||null,req.user!.id]);
  const prior=current.rows[0]?.status??null;
  await client.query('INSERT INTO workspace_institution_verification_events(workspace_id,verification_id,actor_id,event_type,from_status,to_status,summary,source_url) VALUES($1,$2,$3,$4,$5,\'pending\',\'Institution identity details submitted for review.\',$6)',[workspaceId,inserted.rows[0].id,req.user!.id,prior?'resubmitted':'submitted',prior,evidence]);
  await recordEvent(client,workspaceId,req.user!.id,'institution.identity_verification.submitted','institution_verification',inserted.rows[0].id,{fromStatus:prior,toStatus:'pending'});
  return {verification:inserted.rows[0],created:!current.rowCount};
 });
 res.status(result.created?201:200).json({verification:result.verification,organizationVerified:false,message:'Submitted for authorized review. Submitted institution information remains unverified until an administrator reviews official sources.'});
}));

adminInstitutionVerificationRouter.get('/queue',asyncRoute(async(req,res)=>{
 const parsed=z.object({status:z.enum(['pending','needs_information','verified','rejected']).default('pending'),limit:z.coerce.number().int().min(1).max(100).default(50),offset:z.coerce.number().int().min(0).max(10000).default(0)}).safeParse(req.query);
 if(!parsed.success)throw badRequest('Choose a valid verification status and page.');
 const [rows,total]=await Promise.all([
  pool.query(`SELECT v.${verificationFields.split(',').join(',v.')},w.name AS workspace_name FROM workspace_institution_verifications v JOIN customer_workspaces w ON w.id=v.workspace_id WHERE v.status=$1 ORDER BY v.submitted_at,v.id LIMIT $2 OFFSET $3`,[parsed.data.status,parsed.data.limit,parsed.data.offset]),
  pool.query('SELECT count(*)::int AS total FROM workspace_institution_verifications WHERE status=$1',[parsed.data.status]),
 ]);
 res.json({verifications:rows.rows,total:total.rows[0].total,limit:parsed.data.limit,offset:parsed.data.offset});
}));

adminInstitutionVerificationRouter.post('/:workspaceId/review',requireCsrf,asyncRoute(async(req,res)=>{
 const workspaceId=requireUuid(req.params.workspaceId);
 const parsed=z.object({decision:z.enum(['verified','needs_information','rejected']),reviewerNote:z.string().trim().min(20).max(2000),reviewedSourceUrl:z.string().url().max(500).optional()}).strict().safeParse(req.body);
 if(!parsed.success)throw badRequest('Provide a review decision and at least 20 characters of reviewer notes.');
 if(parsed.data.decision==='verified'&&!parsed.data.reviewedSourceUrl)throw badRequest('A verified decision requires the official source reviewed.');
 const reviewedSource=parsed.data.reviewedSourceUrl?httpsReference(parsed.data.reviewedSourceUrl):null;
 const client=await pool.connect();
 try{
  await client.query('BEGIN');
  const current=await client.query(`SELECT v.id,v.status,w.workspace_type FROM workspace_institution_verifications v JOIN customer_workspaces w ON w.id=v.workspace_id WHERE v.workspace_id=$1 FOR UPDATE OF v,w`,[workspaceId]);
  if(!current.rowCount||current.rows[0].workspace_type!=='institution')throw notFound('Pending institution verification not found.');
  if(current.rows[0].status!=='pending')throw Object.assign(new Error('Only a pending institution verification can be reviewed.'),{status:409});
  const verifiedSource=parsed.data.decision==='verified'?reviewedSource:null;
  const updated=await client.query(`UPDATE workspace_institution_verifications SET status=$1,reviewed_by=$2,reviewed_at=now(),reviewer_note=$3,reviewed_source_url=$4,updated_at=now() WHERE workspace_id=$5 RETURNING ${verificationFields}`,[parsed.data.decision,req.user!.id,parsed.data.reviewerNote,verifiedSource,workspaceId]);
  await client.query('INSERT INTO workspace_institution_verification_events(workspace_id,verification_id,actor_id,event_type,from_status,to_status,summary,source_url) VALUES($1,$2,$3,\'reviewed\',\'pending\',$4,$5,$6)',[workspaceId,updated.rows[0].id,req.user!.id,parsed.data.decision,parsed.data.reviewerNote,verifiedSource]);
  await client.query('INSERT INTO workspace_events(workspace_id,actor_id,event_type,target_type,target_id,metadata) VALUES($1,$2,\'institution.identity_verification.reviewed\',\'institution_verification\',$3,$4::jsonb)',[workspaceId,req.user!.id,updated.rows[0].id,JSON.stringify({decision:parsed.data.decision,reviewedSourceUrl:verifiedSource})]);
  await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'institution.identity_verification.reviewed','customer_workspace',$2,$3::jsonb)",[req.user!.id,workspaceId,JSON.stringify({decision:parsed.data.decision,reviewedSourceUrl:verifiedSource})]);
  await client.query('COMMIT');
  res.json({verification:updated.rows[0],organizationVerified:parsed.data.decision==='verified',reviewedByAuthorizedAdministrator:true});
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}));
function sanitizeHttpsReference(value:string|null|undefined){
 if(!value)return null;
 try{const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password)throw new Error();url.search='';url.hash='';return url.toString();}catch{throw badRequest('Use an HTTPS reference without embedded credentials.');}
}
async function reportData(workspaceId:string){
 const [programmes,enquiries,applications]=await Promise.all([
  pool.query('SELECT lifecycle,count(*)::int AS count FROM workspace_institution_programmes WHERE workspace_id=$1 GROUP BY lifecycle',[workspaceId]),
  pool.query('SELECT status,count(*)::int AS count FROM workspace_institution_enquiries WHERE workspace_id=$1 GROUP BY status',[workspaceId]),
  pool.query('SELECT status,count(*)::int AS count FROM workspace_institution_applications WHERE workspace_id=$1 GROUP BY status',[workspaceId]),
 ]);
 const counts=(values:readonly string[],rows:Array<{status?:string;lifecycle?:string;count:number}>,key:'status'|'lifecycle')=>{
  const result:Record<string,number>=Object.fromEntries(values.map(value=>[value,0]));for(const row of rows)result[row[key]??'']=row.count;return result;
 };
 const programmeCounts=counts(programmeLifecycles,programmes.rows,'lifecycle');
 const enquiryCounts=counts(enquiryStatuses,enquiries.rows,'status');
 const applicationCounts=counts(applicationStatuses,applications.rows,'status');
 return {
  totals:{programmes:Object.values(programmeCounts).reduce((a,b)=>a+b,0),enquiries:Object.values(enquiryCounts).reduce((a,b)=>a+b,0),applications:Object.values(applicationCounts).reduce((a,b)=>a+b,0)},
  programmes:programmeCounts,enquiries:enquiryCounts,applications:applicationCounts,
  definitions:{programmeVerification:'Programme values are entered by this workspace and are not verified by ProofPath.',applicationStages:'Admissions stages are manually recorded workspace data; no university portal is connected.',publication:'These records are private and are not published to the student catalogue.'},
  generatedAt:new Date().toISOString(),
 };
}

router.get('/:workspaceId/institution/student',asyncRoute(async(req,res)=>{
 const workspaceId=requireUuid(req.params.workspaceId);const access=await workspaceAccess(workspaceId,req.user!.id);requireInstitution(access);requireStudent(access);
 if(req.user!.role!=='student')throw forbidden('Only student accounts can use the institution enquiry portal.');
 const [programmes,enquiries]=await Promise.all([
  pool.query(`SELECT id,title,award_level,subject_area,campus,intake,duration_text,teaching_language,tuition_amount,tuition_currency,to_char(application_deadline,'YYYY-MM-DD') AS application_deadline,source_url,verification_status FROM workspace_institution_programmes WHERE workspace_id=$1 AND lifecycle='accepting_enquiries' ORDER BY title,id LIMIT 100`,[workspaceId]),
  pool.query(`SELECT e.id,e.programme_id,p.title AS programme_title,e.message,e.status,e.created_at,e.updated_at,a.status AS application_status FROM workspace_institution_enquiries e LEFT JOIN workspace_institution_programmes p ON p.workspace_id=e.workspace_id AND p.id=e.programme_id LEFT JOIN workspace_institution_applications a ON a.workspace_id=e.workspace_id AND a.enquiry_id=e.id WHERE e.workspace_id=$1 AND e.created_by=$2 AND e.source='student_portal' ORDER BY e.updated_at DESC,e.id LIMIT 100`,[workspaceId,req.user!.id]),
 ]);
 res.json({programmes:programmes.rows,enquiries:enquiries.rows,identityVerification:'not_performed',externalApplicationSubmissionEnabled:false,programmeVerification:'institution_entered_unverified'});
}));

router.post('/:workspaceId/institution/student/enquiries',writeLimit,requireCsrf,asyncRoute(async(req,res)=>{
 const workspaceId=requireUuid(req.params.workspaceId);
 const parsed=z.object({programmeId:z.string().uuid(),message:z.string().trim().max(1200).optional().default(''),consent:z.literal(true)}).strict().safeParse(req.body);
 if(!parsed.success)throw badRequest('Choose a programme and explicitly agree to the institution receiving your enquiry details.');
 if(req.user!.role!=='student')throw forbidden('Only student accounts can submit an institution enquiry.');
 const result=await inTransaction(workspaceId,req.user!.id,async(client,access)=>{
  requireStudent(access);
  const account=await client.query('SELECT age_band FROM users WHERE id=$1 FOR SHARE',[req.user!.id]);
  if(account.rows[0]?.age_band!=='18_plus')throw forbidden('This enquiry form is available only to accounts with an adult age classification.');
  const programme=await client.query("SELECT id FROM workspace_institution_programmes WHERE workspace_id=$1 AND id=$2 AND lifecycle='accepting_enquiries' FOR SHARE",[workspaceId,parsed.data.programmeId]);
  if(!programme.rowCount)throw badRequest('Choose a programme currently accepting enquiries in this workspace.');
  const profile=await client.query(`SELECT coalesce(nullif(btrim(p.display_name),''),'ProofPath student') AS contact_name,u.email FROM users u LEFT JOIN student_profiles p ON p.user_id=u.id WHERE u.id=$1`,[req.user!.id]);
  const inserted=await client.query(`INSERT INTO workspace_institution_enquiries(workspace_id,programme_id,contact_name,contact_email,message,source,contact_permission,created_by) VALUES($1,$2,$3,$4,$5,'student_portal','requested_contact',$6) ON CONFLICT (workspace_id,programme_id,created_by) WHERE source='student_portal' AND status NOT IN ('closed','withdrawn') AND created_by IS NOT NULL DO NOTHING RETURNING id,programme_id,message,status,created_at,updated_at`,[workspaceId,parsed.data.programmeId,profile.rows[0].contact_name,String(profile.rows[0].email).toLowerCase(),parsed.data.message,req.user!.id]);
  if(inserted.rowCount){const enquiry=inserted.rows[0];await recordEvent(client,workspaceId,req.user!.id,'institution.student_enquiry.created','institution_enquiry',enquiry.id,{programmeId:parsed.data.programmeId,consentRecorded:true,source:'student_portal'});return{enquiry,idempotent:false};}
  const existing=await client.query(`SELECT id,programme_id,message,status,created_at,updated_at FROM workspace_institution_enquiries WHERE workspace_id=$1 AND programme_id=$2 AND created_by=$3 AND source='student_portal' AND status NOT IN ('closed','withdrawn')`,[workspaceId,parsed.data.programmeId,req.user!.id]);
  if(!existing.rowCount)throw badRequest('The enquiry could not be saved. Please retry.');
  return{enquiry:existing.rows[0],idempotent:true};
 });
 res.status(result.idempotent?200:201).json({...result,outboundMessageSent:false,externalApplicationSubmissionEnabled:false});
}));

router.get('/:workspaceId/institution/report',asyncRoute(async(req,res)=>{
 const workspaceId=requireUuid(req.params.workspaceId);const access=await workspaceAccess(workspaceId,req.user!.id);requireInstitution(access);
 if(!['owner','manager','counsellor','analyst'].includes(access.role))throw forbidden('This workspace role cannot access institution reports.');
 res.json(await reportData(workspaceId));
}));

router.get('/:workspaceId/institution/operations',asyncRoute(async(req,res)=>{
 const workspaceId=requireUuid(req.params.workspaceId);const access=await workspaceAccess(workspaceId,req.user!.id);requireInstitution(access);requireOperationalRole(access);
 const [programmes,enquiries,applications]=await Promise.all([
  pool.query(`SELECT id,title,award_level,subject_area,campus,intake,duration_text,teaching_language,tuition_amount,tuition_currency,to_char(application_deadline,'YYYY-MM-DD') AS application_deadline,source_url,lifecycle,verification_status,created_at,updated_at FROM workspace_institution_programmes WHERE workspace_id=$1 ORDER BY updated_at DESC,id LIMIT 100`,[workspaceId]),
  pool.query(`SELECT e.id,e.programme_id,p.title AS programme_title,e.contact_name,e.contact_email,e.country_code,e.message,e.source,e.contact_permission,e.status,e.created_at,e.updated_at FROM workspace_institution_enquiries e LEFT JOIN workspace_institution_programmes p ON p.workspace_id=e.workspace_id AND p.id=e.programme_id WHERE e.workspace_id=$1 ORDER BY e.updated_at DESC,e.id LIMIT 100`,[workspaceId]),
  pool.query(`SELECT a.id,a.enquiry_id,a.programme_id,p.title AS programme_title,e.contact_name,e.contact_email,a.status,a.decision_notes,a.submitted_at,a.created_at,a.updated_at FROM workspace_institution_applications a JOIN workspace_institution_enquiries e ON e.workspace_id=a.workspace_id AND e.id=a.enquiry_id LEFT JOIN workspace_institution_programmes p ON p.workspace_id=a.workspace_id AND p.id=a.programme_id WHERE a.workspace_id=$1 ORDER BY a.updated_at DESC,a.id LIMIT 100`,[workspaceId]),
 ]);
 res.json({programmes:programmes.rows,enquiries:enquiries.rows,applications:applications.rows,limit:100,outboundMessagingEnabled:false,publicationEnabled:false});
}));

router.post('/:workspaceId/institution/programmes',writeLimit,requireCsrf,asyncRoute(async(req,res)=>{
 const workspaceId=requireUuid(req.params.workspaceId);
 const parsed=z.object({title:z.string().trim().min(2).max(200),awardLevel:z.string().trim().max(80).nullable().optional(),subjectArea:z.string().trim().max(160).nullable().optional(),campus:z.string().trim().max(160).nullable().optional(),intake:z.string().trim().max(100).nullable().optional(),durationText:z.string().trim().max(100).nullable().optional(),teachingLanguage:z.string().trim().max(80).nullable().optional(),tuitionAmount:z.number().finite().min(0).nullable().optional(),tuitionCurrency:z.string().trim().regex(/^[A-Za-z]{3}$/).transform(value=>value.toUpperCase()).nullable().optional(),applicationDeadline:z.string().date().nullable().optional(),sourceUrl:z.string().url().nullable().optional()}).strict().safeParse(req.body);
 if(!parsed.success)throw badRequest('Enter a programme title and valid optional private details.');
 const hasTuitionAmount=parsed.data.tuitionAmount!==undefined&&parsed.data.tuitionAmount!==null;
 const hasTuitionCurrency=parsed.data.tuitionCurrency!==undefined&&parsed.data.tuitionCurrency!==null&&parsed.data.tuitionCurrency!=='';
 if(hasTuitionAmount!==hasTuitionCurrency)throw badRequest('Tuition amount and currency must be entered together.');
 const sourceUrl=sanitizeHttpsReference(parsed.data.sourceUrl);
 const programme=await inTransaction(workspaceId,req.user!.id,async(client,access)=>{
  requireOperationalRole(access);
  const result=await client.query(`INSERT INTO workspace_institution_programmes(workspace_id,title,award_level,subject_area,campus,intake,duration_text,teaching_language,tuition_amount,tuition_currency,application_deadline,source_url,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id,title,award_level,subject_area,campus,intake,duration_text,teaching_language,tuition_amount,tuition_currency,to_char(application_deadline,'YYYY-MM-DD') AS application_deadline,source_url,lifecycle,verification_status,created_at,updated_at`,[workspaceId,parsed.data.title,parsed.data.awardLevel||null,parsed.data.subjectArea||null,parsed.data.campus||null,parsed.data.intake||null,parsed.data.durationText||null,parsed.data.teachingLanguage||null,parsed.data.tuitionAmount??null,parsed.data.tuitionCurrency??null,parsed.data.applicationDeadline??null,sourceUrl,req.user!.id]);
  await recordEvent(client,workspaceId,req.user!.id,'institution.programme.created','institution_programme',result.rows[0].id,{verificationStatus:'institution_entered_unverified',sourceUrlProvided:!!sourceUrl});return result.rows[0];
 });
 res.status(201).json({programme,publicationEnabled:false});
}));

router.patch('/:workspaceId/institution/programmes/:programmeId',writeLimit,requireCsrf,asyncRoute(async(req,res)=>{
 const workspaceId=requireUuid(req.params.workspaceId),programmeId=requireUuid(req.params.programmeId);
 const parsed=z.object({lifecycle:z.enum(programmeLifecycles)}).strict().safeParse(req.body);if(!parsed.success)throw badRequest('Choose a valid internal programme status.');
 const programme=await inTransaction(workspaceId,req.user!.id,async(client,access)=>{
  requireOperationalRole(access);
  const current=await client.query('SELECT lifecycle FROM workspace_institution_programmes WHERE workspace_id=$1 AND id=$2 FOR UPDATE',[workspaceId,programmeId]);if(!current.rowCount)throw notFound('Institution programme not found.');
  const result=await client.query(`UPDATE workspace_institution_programmes SET lifecycle=$1,updated_at=now() WHERE workspace_id=$2 AND id=$3 RETURNING id,title,lifecycle,verification_status,updated_at`,[parsed.data.lifecycle,workspaceId,programmeId]);
  if(current.rows[0].lifecycle!==parsed.data.lifecycle)await recordEvent(client,workspaceId,req.user!.id,'institution.programme.lifecycle_changed','institution_programme',programmeId,{from:current.rows[0].lifecycle,to:parsed.data.lifecycle});return result.rows[0];
 });res.json({programme,publicationEnabled:false});
}));

router.post('/:workspaceId/institution/enquiries',writeLimit,requireCsrf,asyncRoute(async(req,res)=>{
 const workspaceId=requireUuid(req.params.workspaceId);
 const parsed=z.object({programmeId:z.string().uuid().nullable().optional(),contactName:z.string().trim().min(2).max(160),contactEmail:z.union([z.string().trim().email().max(254),z.literal(''),z.null()]).optional(),countryCode:z.preprocess(value=>typeof value==='string'&&value?value.toUpperCase():value,z.string().regex(/^[A-Z]{2}$/).nullable().optional()),message:z.string().trim().max(2500).optional(),source:z.enum(['institution_website','event','referral','manual','other']).default('manual'),contactPermission:z.enum(contactPermissions).default('unconfirmed')}).strict().safeParse(req.body);
 if(!parsed.success)throw badRequest('Enter a contact name and valid optional enquiry details.');
 const enquiry=await inTransaction(workspaceId,req.user!.id,async(client,access)=>{
  requireOperationalRole(access);
  if(parsed.data.programmeId){const programme=await client.query("SELECT 1 FROM workspace_institution_programmes WHERE workspace_id=$1 AND id=$2 AND lifecycle='accepting_enquiries' FOR SHARE",[workspaceId,parsed.data.programmeId]);if(!programme.rowCount)throw badRequest('Choose a programme currently accepting internal enquiries in this workspace.');}
  const result=await client.query(`INSERT INTO workspace_institution_enquiries(workspace_id,programme_id,contact_name,contact_email,country_code,message,source,contact_permission,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id,programme_id,contact_name,contact_email,country_code,message,source,contact_permission,status,created_at,updated_at`,[workspaceId,parsed.data.programmeId??null,parsed.data.contactName,parsed.data.contactEmail?parsed.data.contactEmail.toLowerCase():null,parsed.data.countryCode??null,parsed.data.message??'',parsed.data.source,parsed.data.contactPermission,req.user!.id]);
  await recordEvent(client,workspaceId,req.user!.id,'institution.enquiry.created','institution_enquiry',result.rows[0].id,{source:parsed.data.source,contactPermission:parsed.data.contactPermission});return result.rows[0];
 });res.status(201).json({enquiry,outboundMessageSent:false});
}));

router.patch('/:workspaceId/institution/enquiries/:enquiryId',writeLimit,requireCsrf,asyncRoute(async(req,res)=>{
 const workspaceId=requireUuid(req.params.workspaceId),enquiryId=requireUuid(req.params.enquiryId);
 const parsed=z.object({status:z.enum(enquiryStatuses).optional(),contactPermission:z.enum(contactPermissions).optional()}).strict().safeParse(req.body);if(!parsed.success||Object.keys(parsed.data??{}).length===0)throw badRequest('Choose a valid enquiry update.');
 const enquiry=await inTransaction(workspaceId,req.user!.id,async(client,access)=>{
  requireOperationalRole(access);const current=await client.query('SELECT status,contact_permission FROM workspace_institution_enquiries WHERE workspace_id=$1 AND id=$2 FOR UPDATE',[workspaceId,enquiryId]);if(!current.rowCount)throw notFound('Institution enquiry not found.');
  const result=await client.query(`UPDATE workspace_institution_enquiries SET status=coalesce($1,status),contact_permission=coalesce($2,contact_permission),updated_at=now() WHERE workspace_id=$3 AND id=$4 RETURNING id,status,contact_permission,updated_at`,[parsed.data.status??null,parsed.data.contactPermission??null,workspaceId,enquiryId]);
  await recordEvent(client,workspaceId,req.user!.id,'institution.enquiry.updated','institution_enquiry',enquiryId,{fromStatus:current.rows[0].status,toStatus:result.rows[0].status,contactPreferenceChanged:current.rows[0].contact_permission!==result.rows[0].contact_permission});return result.rows[0];
 });res.json({enquiry,outboundMessageSent:false});
}));

router.post('/:workspaceId/institution/enquiries/:enquiryId/applications',writeLimit,requireCsrf,asyncRoute(async(req,res)=>{
 const workspaceId=requireUuid(req.params.workspaceId),enquiryId=requireUuid(req.params.enquiryId);
 const application=await inTransaction(workspaceId,req.user!.id,async(client,access)=>{
  requireOperationalRole(access);const enquiry=await client.query('SELECT programme_id,status FROM workspace_institution_enquiries WHERE workspace_id=$1 AND id=$2 FOR UPDATE',[workspaceId,enquiryId]);if(!enquiry.rowCount)throw notFound('Institution enquiry not found.');
  if(['closed','withdrawn','application_started'].includes(enquiry.rows[0].status))throw badRequest('This enquiry cannot start another application record.');
  const result=await client.query(`INSERT INTO workspace_institution_applications(workspace_id,enquiry_id,programme_id,created_by) VALUES($1,$2,$3,$4) RETURNING id,enquiry_id,programme_id,status,decision_notes,submitted_at,created_at,updated_at`,[workspaceId,enquiryId,enquiry.rows[0].programme_id,req.user!.id]);
  await client.query("UPDATE workspace_institution_enquiries SET status='application_started',updated_at=now() WHERE workspace_id=$1 AND id=$2",[workspaceId,enquiryId]);
  await recordEvent(client,workspaceId,req.user!.id,'institution.application.created','institution_application',result.rows[0].id,{enquiryId,programmeId:enquiry.rows[0].programme_id});return result.rows[0];
 });res.status(201).json({application,externalSubmissionConfirmed:false});
}));

const applicationTransitions:Record<string,string[]>={received:['screening','withdrawn'],screening:['offer_made','declined','withdrawn'],offer_made:['accepted','declined','withdrawn'],accepted:['enrolled','withdrawn'],declined:[],enrolled:[],withdrawn:[]};
router.patch('/:workspaceId/institution/applications/:applicationId',writeLimit,requireCsrf,asyncRoute(async(req,res)=>{
 const workspaceId=requireUuid(req.params.workspaceId),applicationId=requireUuid(req.params.applicationId);
 const parsed=z.object({status:z.enum(applicationStatuses).optional(),decisionNotes:z.string().trim().max(2500).optional()}).strict().safeParse(req.body);if(!parsed.success||Object.keys(parsed.data??{}).length===0)throw badRequest('Choose a valid admission status or decision note.');
 const application=await inTransaction(workspaceId,req.user!.id,async(client,access)=>{
  requireOperationalRole(access);const current=await client.query('SELECT status FROM workspace_institution_applications WHERE workspace_id=$1 AND id=$2 FOR UPDATE',[workspaceId,applicationId]);if(!current.rowCount)throw notFound('Institution application not found.');
  const nextStatus=parsed.data.status??current.rows[0].status;if(nextStatus!==current.rows[0].status&&!applicationTransitions[current.rows[0].status]?.includes(nextStatus))throw badRequest(`Application status cannot move from ${current.rows[0].status} to ${nextStatus}.`);
  const result=await client.query(`UPDATE workspace_institution_applications SET status=$1,decision_notes=coalesce($2,decision_notes),updated_at=now() WHERE workspace_id=$3 AND id=$4 RETURNING id,enquiry_id,programme_id,status,decision_notes,submitted_at,created_at,updated_at`,[nextStatus,parsed.data.decisionNotes??null,workspaceId,applicationId]);
  await recordEvent(client,workspaceId,req.user!.id,'institution.application.updated','institution_application',applicationId,{fromStatus:current.rows[0].status,toStatus:nextStatus,notesUpdated:parsed.data.decisionNotes!==undefined});return result.rows[0];
 });res.json({application,externalSubmissionConfirmed:false});
}));

export default router;
