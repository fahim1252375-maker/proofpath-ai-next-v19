import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../../db/index.js';
import { requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, notFound, query, requireUuid } from '../../lib.js';

const router = Router(); router.use(requireAuth);
const statuses = ['interested','researching','preparing','ready_to_apply','submitted','under_review','interview','conditional_offer','unconditional_offer','rejected','withdrawn','decided'] as const;
const depositStatuses = ['not_recorded','not_required','pending','student_reported_paid','waived'] as const;
const applicationStatusTransitions: Record<(typeof statuses)[number], readonly (typeof statuses)[number][]> = {
  interested: ['researching','preparing','withdrawn'],
  researching: ['interested','preparing','withdrawn'],
  preparing: ['researching','ready_to_apply','withdrawn'],
  ready_to_apply: ['preparing','submitted','withdrawn'],
  submitted: ['under_review','interview','conditional_offer','unconditional_offer','rejected','withdrawn'],
  under_review: ['submitted','interview','conditional_offer','unconditional_offer','rejected','withdrawn'],
  interview: ['under_review','conditional_offer','unconditional_offer','rejected','withdrawn'],
  conditional_offer: ['unconditional_offer','decided','rejected','withdrawn'],
  unconditional_offer: ['conditional_offer','decided','rejected','withdrawn'],
  rejected: ['researching','withdrawn'],
  withdrawn: ['interested'],
  decided: ['unconditional_offer'],
};
const submissionEvidenceSchema = z.object({
  confirmed: z.literal(true),
  sourceTitle: z.string().trim().min(3).max(240),
  sourceUrl: z.string().url().max(2048).transform(value => { const url = new URL(value); url.search = ''; url.hash = ''; return url.toString(); }).refine(value => { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password; }, 'Use an HTTPS evidence reference without embedded credentials.'),
  submittedAt: z.string().date(),
}).strict();
const depositEvidenceUrlSchema = z.string().url().max(2048).transform(value => { const url = new URL(value); url.search = ''; url.hash = ''; return url.toString(); }).refine(value => { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password; }, 'Use an HTTPS deposit evidence reference without embedded credentials.');
const offerDetailsSchema = z.object({
  tuitionAmount: z.number().finite().min(0).nullable().optional(),
  tuitionCurrency: z.string().regex(/^[A-Z]{3}$/).nullable().optional(),
  livingCostAmount: z.number().finite().min(0).nullable().optional(),
  livingCostCurrency: z.string().regex(/^[A-Z]{3}$/).nullable().optional(),
  scholarshipAmount: z.number().finite().min(0).nullable().optional(),
  scholarshipCurrency: z.string().regex(/^[A-Z]{3}$/).nullable().optional(),
  depositAmount: z.number().finite().min(0).nullable().optional(),
  depositCurrency: z.string().regex(/^[A-Z]{3}$/).nullable().optional(),
  comparisonPeriod: z.string().trim().min(1).max(80).nullable().optional(),
  acceptanceDeadline: z.string().date().nullable().optional(),
  conditions: z.string().trim().max(2000).nullable().optional(),
  decisionNotes: z.string().trim().max(1200).nullable().optional(),
  sourceUrl: z.string().url().nullable().optional(),
  sourceTitle: z.string().trim().min(1).max(240).nullable().optional(),
  checkedAt: z.string().date().nullable().optional(),
}).strict().superRefine((offer, context) => {
  for (const [amountKey, currencyKey] of [['tuitionAmount', 'tuitionCurrency'], ['livingCostAmount', 'livingCostCurrency'], ['scholarshipAmount', 'scholarshipCurrency'], ['depositAmount', 'depositCurrency']] as const) {
    if (offer[amountKey] != null && !offer[currencyKey]) context.addIssue({ code: z.ZodIssueCode.custom, path: [currencyKey], message: 'A currency is required when an amount is provided.' });
  }
  if (offer.sourceUrl) {
    try { const source = new URL(offer.sourceUrl); if (source.protocol !== 'https:' || source.username || source.password) context.addIssue({ code: z.ZodIssueCode.custom, path: ['sourceUrl'], message: 'Use an HTTPS source URL without embedded credentials.' }); }
    catch { context.addIssue({ code: z.ZodIssueCode.custom, path: ['sourceUrl'], message: 'Enter a valid HTTPS source URL.' }); }
    if (!offer.sourceTitle) context.addIssue({ code: z.ZodIssueCode.custom, path: ['sourceTitle'], message: 'Name the source used for these offer details.' });
  }
  if (offer.checkedAt && !offer.sourceUrl) context.addIssue({ code: z.ZodIssueCode.custom, path: ['sourceUrl'], message: 'Add a source URL before recording when it was checked.' });
});
const getOwned = async (id: string, userId: string) => { const rows = await query<any>`SELECT a.*,to_char(a.deposit_due_date,'YYYY-MM-DD') AS deposit_due_date,to_char(a.deposit_paid_at,'YYYY-MM-DD') AS deposit_paid_at,o.title AS opportunity_title,o.deadline AS opportunity_deadline,org.name AS organization_name FROM applications a JOIN opportunities o ON o.id=a.opportunity_id LEFT JOIN organizations org ON org.id=o.organization_id WHERE a.id=${id} AND a.user_id=${userId}`; return rows[0]; };
const detail = async (id: string, userId: string) => { const application = await getOwned(id,userId); if (!application) throw notFound('Application not found'); const [tasks,documents,events] = await Promise.all([query`SELECT * FROM application_tasks WHERE application_id=${id} AND user_id=${userId} ORDER BY completed_at NULLS FIRST,due_at NULLS LAST`,query`SELECT d.id,d.file_name,d.category,d.mime_type,d.size_bytes,d.expires_at,ad.required,ad.submitted FROM application_documents ad JOIN student_documents d ON d.id=ad.document_id WHERE ad.application_id=${id} AND ad.user_id=${userId} AND d.deleted_at IS NULL ORDER BY d.file_name`,query`SELECT * FROM application_events WHERE application_id=${id} AND user_id=${userId} ORDER BY created_at DESC`]); return { application, tasks, documents, events }; };

router.get('/', asyncRoute(async (req,res) => { const rows = await query<any>`SELECT a.*,to_char(a.deposit_due_date,'YYYY-MM-DD') AS deposit_due_date,to_char(a.deposit_paid_at,'YYYY-MM-DD') AS deposit_paid_at,o.title AS opportunity_title,o.deadline AS opportunity_deadline,org.name AS organization_name,(SELECT count(*)::int FROM application_tasks t WHERE t.application_id=a.id AND t.user_id=a.user_id AND t.completed_at IS NULL) AS open_tasks,(SELECT count(*)::int FROM application_documents d WHERE d.application_id=a.id AND d.user_id=a.user_id AND d.submitted=true) AS submitted_documents FROM applications a JOIN opportunities o ON o.id=a.opportunity_id LEFT JOIN organizations org ON org.id=o.organization_id WHERE a.user_id=${req.user!.id} ORDER BY a.updated_at DESC`; res.json({ applications: rows.map((row:any)=>{const transitions=applicationStatusTransitions[row.status as (typeof statuses)[number]]??[];return {...row,allowed_statuses:[row.status,...transitions.filter(status=>status!=='submitted')],can_record_submission:transitions.includes('submitted')}}) }); }));
router.get('/offers/compare', asyncRoute(async (req,res) => { const rows = await query<any>`SELECT a.id,a.status,a.country_code,a.programme_name,a.intake,a.offer_details,a.deposit_status,to_char(a.deposit_due_date,'YYYY-MM-DD') AS deposit_due_date,to_char(a.deposit_paid_at,'YYYY-MM-DD') AS deposit_paid_at,a.deposit_notes,a.deposit_evidence_title,a.deposit_evidence_url,a.updated_at,o.title AS opportunity_title,org.name AS organization_name FROM applications a JOIN opportunities o ON o.id=a.opportunity_id LEFT JOIN organizations org ON org.id=o.organization_id WHERE a.user_id=${req.user!.id} AND a.status IN ('conditional_offer','unconditional_offer') ORDER BY a.updated_at DESC`; res.json({ offers: rows }); }));
router.post('/', requireCsrf, asyncRoute(async (req,res) => { const p=z.object({opportunityId:z.string().uuid(),notes:z.string().max(4000).optional(),countryCode:z.string().length(2).toUpperCase().nullable().optional(),programmeName:z.string().max(240).nullable().optional(),intake:z.string().max(120).nullable().optional(),applicationDeadline:z.string().date().nullable().optional(),portalUrl:z.string().url().nullable().optional()}).safeParse(req.body); if(!p.success) throw badRequest('Select a valid opportunity and application details.'); const opp=await query`SELECT id FROM opportunities WHERE id=${p.data.opportunityId} AND status='published'`; if(!opp.length) throw notFound('Opportunity not found'); const rows=await query<any>`INSERT INTO applications(user_id,opportunity_id,status,notes,country_code,programme_name,intake,application_deadline,portal_url) VALUES(${req.user!.id},${p.data.opportunityId},'interested',${p.data.notes??''},${p.data.countryCode??null},${p.data.programmeName??null},${p.data.intake??null},${p.data.applicationDeadline??null},${p.data.portalUrl??null}) ON CONFLICT(user_id,opportunity_id) DO UPDATE SET updated_at=now() RETURNING *`; await query`INSERT INTO application_events(application_id,user_id,event_type,to_status,notes) VALUES(${rows[0].id},${req.user!.id},'application.created',${rows[0].status},${p.data.notes??''})`; res.status(201).json({application:rows[0]}); }));
router.get('/:id', asyncRoute(async (req,res) => res.json(await detail(requireUuid(req.params.id),req.user!.id))));
router.post('/:id/submission-evidence', requireCsrf, asyncRoute(async (req,res) => {
  const id=requireUuid(req.params.id);const parsed=submissionEvidenceSchema.safeParse(req.body);
  if(!parsed.success) throw badRequest('Confirm the external submission and provide its title, HTTPS evidence reference, and submission date.');
  const client=await pool.connect();let inTransaction=false;
  try {
    await client.query('BEGIN');inTransaction=true;
    const found=await client.query("SELECT *,to_char(deposit_due_date,'YYYY-MM-DD') AS deposit_due_date,to_char(deposit_paid_at,'YYYY-MM-DD') AS deposit_paid_at FROM applications WHERE id=$1 AND user_id=$2 FOR UPDATE",[id,req.user!.id]);
    if(!found.rowCount) throw notFound('Application not found');
    const before=found.rows[0];
    if(!applicationStatusTransitions[before.status as (typeof statuses)[number]]?.includes('submitted')) throw badRequest(`Application status cannot move from ${before.status.replaceAll('_',' ')} to submitted.`);
    const updated=await client.query("UPDATE applications SET status='submitted',updated_at=now() WHERE id=$1 AND user_id=$2 RETURNING *",[id,req.user!.id]);
    const metadata={recorded_by:'student',submitted_at:parsed.data.submittedAt,evidence_source_title:parsed.data.sourceTitle,evidence_source_url:parsed.data.sourceUrl,evidence_source_parameters_removed:true,independently_verified:false};
    await client.query("INSERT INTO application_events(application_id,user_id,event_type,from_status,to_status,notes,metadata) VALUES($1,$2,'application.external_submission_recorded',$3,'submitted','Student confirmed submission through an external portal. ProofPath did not submit or independently verify this application.',$4::jsonb)",[id,req.user!.id,before.status,JSON.stringify(metadata)]);
    await client.query('COMMIT');inTransaction=false;res.status(201).json({application:updated.rows[0],submission:{...metadata}});
  } catch(error) { if(inTransaction) await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}));
router.patch('/:id', requireCsrf, asyncRoute(async (req,res) => {
  const id=requireUuid(req.params.id);
  const parsed=z.object({status:z.enum(statuses).optional(),notes:z.string().max(4000).optional(),countryCode:z.string().length(2).toUpperCase().nullable().optional(),programmeName:z.string().max(240).nullable().optional(),intake:z.string().max(120).nullable().optional(),applicationDeadline:z.string().date().nullable().optional(),portalUrl:z.string().url().nullable().optional(),eligibilityStatus:z.string().max(40).optional(),interviewStatus:z.string().max(40).optional(),decisionStatus:z.string().max(40).optional(),offerDetails:offerDetailsSchema.optional(),depositStatus:z.enum(depositStatuses).optional(),depositDueDate:z.string().date().nullable().optional(),depositPaidAt:z.string().date().nullable().optional(),depositNotes:z.string().trim().max(1200).optional(),depositEvidenceTitle:z.string().trim().min(2).max(240).nullable().optional(),depositEvidenceUrl:depositEvidenceUrlSchema.nullable().optional()}).strict().safeParse(req.body);
  if(!parsed.success||!Object.keys(parsed.data).length) throw badRequest('Invalid application update. Check offer currency, evidence, and deposit fields.');
  const input=parsed.data;
  const client=await pool.connect(); let inTransaction=false;
  try {
    await client.query('BEGIN'); inTransaction=true;
    const found=await client.query('SELECT * FROM applications WHERE id=$1 AND user_id=$2 FOR UPDATE',[id,req.user!.id]);
    if(!found.rowCount) throw notFound('Application not found');
    const before=found.rows[0];
    const nextStatus=input.status??before.status;
    if(input.status==='submitted'&&before.status!=='submitted') throw badRequest('Use the external submission evidence form to record a student-confirmed submission.');
    if(nextStatus!==before.status&&!applicationStatusTransitions[before.status as (typeof statuses)[number]]?.includes(nextStatus)) throw badRequest(`Application status cannot move from ${before.status.replaceAll('_',' ')} to ${nextStatus.replaceAll('_',' ')}.`);
    const nextValues={
      status:nextStatus,
      notes:input.notes??before.notes,
      countryCode:input.countryCode===undefined?before.country_code:input.countryCode,
      programmeName:input.programmeName===undefined?before.programme_name:input.programmeName,
      intake:input.intake===undefined?before.intake:input.intake,
      applicationDeadline:input.applicationDeadline===undefined?before.application_deadline:input.applicationDeadline,
      portalUrl:input.portalUrl===undefined?before.portal_url:input.portalUrl,
      eligibilityStatus:input.eligibilityStatus??before.eligibility_status,
      interviewStatus:input.interviewStatus??before.interview_status,
      decisionStatus:input.decisionStatus??before.decision_status,
      offerDetails:input.offerDetails===undefined?(before.offer_details??{}):input.offerDetails,
      depositStatus:input.depositStatus??before.deposit_status,
      depositDueDate:input.depositDueDate===undefined?before.deposit_due_date:input.depositDueDate,
      depositPaidAt:input.depositPaidAt===undefined?(input.depositStatus!==undefined&&input.depositStatus!==before.deposit_status&&input.depositStatus!=='student_reported_paid'?null:before.deposit_paid_at):input.depositPaidAt,
      depositNotes:input.depositNotes??before.deposit_notes,
      depositEvidenceTitle:input.depositEvidenceTitle===undefined?before.deposit_evidence_title:input.depositEvidenceTitle,
      depositEvidenceUrl:input.depositEvidenceUrl===undefined?before.deposit_evidence_url:input.depositEvidenceUrl,
    };
    if(nextValues.depositPaidAt && nextValues.depositStatus!=='student_reported_paid') throw badRequest('A payment date is valid only when marked student-reported as paid.');
    if((nextValues.depositEvidenceTitle==null)!==(nextValues.depositEvidenceUrl==null)) throw badRequest('Provide both the deposit evidence title and HTTPS reference, or clear both.');
    const updated=await client.query("UPDATE applications SET status=$1,notes=$2,country_code=$3,programme_name=$4,intake=$5,application_deadline=$6,portal_url=$7,eligibility_status=$8,interview_status=$9,decision_status=$10,offer_details=$11::jsonb,deposit_status=$12,deposit_due_date=$13,deposit_paid_at=$14,deposit_notes=$15,deposit_evidence_title=$16,deposit_evidence_url=$17,updated_at=now() WHERE id=$18 AND user_id=$19 RETURNING *,to_char(deposit_due_date,'YYYY-MM-DD') AS deposit_due_date,to_char(deposit_paid_at,'YYYY-MM-DD') AS deposit_paid_at",[nextValues.status,nextValues.notes,nextValues.countryCode,nextValues.programmeName,nextValues.intake,nextValues.applicationDeadline,nextValues.portalUrl,nextValues.eligibilityStatus,nextValues.interviewStatus,nextValues.decisionStatus,JSON.stringify(nextValues.offerDetails),nextValues.depositStatus,nextValues.depositDueDate,nextValues.depositPaidAt,nextValues.depositNotes,nextValues.depositEvidenceTitle,nextValues.depositEvidenceUrl,id,req.user!.id]);
    if(nextStatus!==before.status) await client.query("INSERT INTO application_events(application_id,user_id,event_type,from_status,to_status,notes) VALUES($1,$2,'application.status_changed',$3,$4,'')",[id,req.user!.id,before.status,nextStatus]);
    const detailChangedFields:string[]=[];
    if(input.countryCode!==undefined&&before.country_code!==nextValues.countryCode) detailChangedFields.push('country_code');
    if(input.programmeName!==undefined&&before.programme_name!==nextValues.programmeName) detailChangedFields.push('programme_name');
    if(input.intake!==undefined&&before.intake!==nextValues.intake) detailChangedFields.push('intake');
    if(input.applicationDeadline!==undefined&&before.application_deadline!==nextValues.applicationDeadline) detailChangedFields.push('application_deadline');
    if(input.portalUrl!==undefined&&before.portal_url!==nextValues.portalUrl) detailChangedFields.push('portal_url');
    if(input.eligibilityStatus!==undefined&&before.eligibility_status!==nextValues.eligibilityStatus) detailChangedFields.push('eligibility_status');
    if(input.interviewStatus!==undefined&&before.interview_status!==nextValues.interviewStatus) detailChangedFields.push('interview_status');
    if(input.decisionStatus!==undefined&&before.decision_status!==nextValues.decisionStatus) detailChangedFields.push('decision_status');
    if(detailChangedFields.length) await client.query("INSERT INTO application_events(application_id,user_id,event_type,from_status,to_status,notes) VALUES($1,$2,'application.details_updated',$3,$4,$5)",[id,req.user!.id,before.status,nextStatus,detailChangedFields.join(', ')]);
    if(input.offerDetails!==undefined&&JSON.stringify(input.offerDetails)!==JSON.stringify(before.offer_details??{})) {
      const fields=Object.keys(input.offerDetails).filter(key=>input.offerDetails?.[key as keyof typeof input.offerDetails]!==undefined);
      await client.query("INSERT INTO application_events(application_id,user_id,event_type,from_status,to_status,notes) VALUES($1,$2,'application.offer_details_updated',$3,$4,$5)",[id,req.user!.id,before.status,nextStatus,fields.join(', ')]);
    }
    const priorDeposit = { status: before.deposit_status ?? 'not_recorded', dueDate: before.deposit_due_date ? String(before.deposit_due_date).slice(0,10) : null, paidAt: before.deposit_paid_at ? String(before.deposit_paid_at).slice(0,10) : null, notes: before.deposit_notes ?? '', evidenceTitle: before.deposit_evidence_title ?? null, evidenceUrl: before.deposit_evidence_url ?? null };
    const nextDeposit = { status: nextValues.depositStatus, dueDate: nextValues.depositDueDate ? String(nextValues.depositDueDate).slice(0,10) : null, paidAt: nextValues.depositPaidAt ? String(nextValues.depositPaidAt).slice(0,10) : null, notes: nextValues.depositNotes, evidenceTitle: nextValues.depositEvidenceTitle, evidenceUrl: nextValues.depositEvidenceUrl };
    const depositChanged = Object.keys(nextDeposit).some(key => nextDeposit[key as keyof typeof nextDeposit] !== priorDeposit[key as keyof typeof priorDeposit]);
    if(depositChanged) {
      const eventType = priorDeposit.status !== nextDeposit.status ? 'application.deposit_status_changed' : 'application.deposit_details_updated';
      const metadata = { recorded_by: 'student', independently_verified: false, deposit_status: nextDeposit.status, deposit_due_date: nextDeposit.dueDate, deposit_paid_at: nextDeposit.paidAt, evidence_source_title: nextDeposit.evidenceTitle, evidence_source_url: nextDeposit.evidenceUrl };
      const eventNote = nextDeposit.status === 'student_reported_paid' ? 'Student reported the deposit as paid; ProofPath did not verify payment.' : `Student updated deposit tracking to ${nextDeposit.status.replaceAll('_',' ')}; no payment was initiated or verified.`;
      await client.query('INSERT INTO application_events(application_id,user_id,event_type,from_status,to_status,notes,metadata) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)',[id,req.user!.id,eventType,before.status,nextStatus,eventNote,JSON.stringify(metadata)]);
    }
    await client.query('COMMIT'); inTransaction=false;
    res.json({application:updated.rows[0]});
  } catch(error) { if(inTransaction) await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}));
router.post('/:id/tasks', requireCsrf, asyncRoute(async (req,res) => { const id=requireUuid(req.params.id); if(!await getOwned(id,req.user!.id)) throw notFound('Application not found'); const p=z.object({title:z.string().trim().min(1).max(240),dueAt:z.string().datetime().nullable().optional()}).safeParse(req.body); if(!p.success) throw badRequest('Enter a task title and valid due date.'); const rows=await query`INSERT INTO application_tasks(user_id,application_id,title,due_at) VALUES(${req.user!.id},${id},${p.data.title},${p.data.dueAt??null}) RETURNING *`; await query`INSERT INTO application_events(application_id,user_id,event_type,notes) VALUES(${id},${req.user!.id},'application.task_added',${p.data.title})`; res.status(201).json({task:rows[0]}); }));
router.post('/:id/documents', requireCsrf, asyncRoute(async (req,res) => { const id=requireUuid(req.params.id); if(!await getOwned(id,req.user!.id)) throw notFound('Application not found'); const p=z.object({documentId:z.string().uuid(),required:z.boolean().default(false),submitted:z.boolean().default(false)}).safeParse(req.body); if(!p.success) throw badRequest('Select a valid private document.'); const doc=await query`SELECT id FROM student_documents WHERE id=${p.data.documentId} AND user_id=${req.user!.id} AND deleted_at IS NULL`; if(!doc.length) throw notFound('Document not found'); const rows=await query`INSERT INTO application_documents(application_id,document_id,user_id,required,submitted) VALUES(${id},${p.data.documentId},${req.user!.id},${p.data.required},${p.data.submitted}) ON CONFLICT(application_id,document_id) DO UPDATE SET required=EXCLUDED.required,submitted=EXCLUDED.submitted RETURNING *`; res.status(201).json({applicationDocument:rows[0]}); }));
router.delete('/:id/documents/:documentId', requireCsrf, asyncRoute(async (req,res) => { const id=requireUuid(req.params.id); const documentId=requireUuid(req.params.documentId); const rows=await query`DELETE FROM application_documents WHERE application_id=${id} AND document_id=${documentId} AND user_id=${req.user!.id} RETURNING application_id`; if(!rows.length) throw notFound('Application document not found'); res.status(204).end(); }));
export default router;
