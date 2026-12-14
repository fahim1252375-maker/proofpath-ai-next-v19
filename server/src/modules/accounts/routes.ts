import { Router } from 'express';
import { z } from 'zod';
import { asyncRoute, badRequest, query, sha256 } from '../../lib.js';
import { requireAuth, requireCsrf, clearSessionCookies } from '../../auth.js';
import { pool } from '../../../db/index.js';
const router=Router();router.use(requireAuth);
router.get('/export',asyncRoute(async(req,res)=>{
 const id=req.user!.id;
 const [user,profile,onboarding,goals,subjects,skills,achievements,saved,eligibility,applications,tasks,notifications,conversations,messages,preferences,cvs,cvVersions,researchItems,savedSearches,studyBudgets,studyBudgetItems,testPlans,testStudySessions,pathfinderPreferences,pathfinderRecommendations,comparisonItems,pathfinderMilestones,aiUsageEvents]=await Promise.all([
  query`SELECT id,email,role,age_band,terms_accepted_at,created_at FROM users WHERE id=${id}`,
  query`SELECT * FROM student_profiles WHERE user_id=${id}`,
  query`SELECT * FROM onboarding_progress WHERE user_id=${id}`,
  query`SELECT * FROM academic_goals WHERE user_id=${id}`,
  query`SELECT s.name FROM profile_subjects ps JOIN subjects s ON s.id=ps.subject_id WHERE ps.user_id=${id}`,
  query`SELECT * FROM skills WHERE user_id=${id}`,
  query`SELECT * FROM achievements WHERE user_id=${id}`,
  query`SELECT so.created_at AS saved_at,o.* FROM saved_opportunities so JOIN opportunities o ON o.id=so.opportunity_id WHERE so.user_id=${id}`,
  query`SELECT * FROM eligibility_results WHERE user_id=${id}`,
  query`SELECT *,to_char(deposit_due_date,'YYYY-MM-DD') AS deposit_due_date,to_char(deposit_paid_at,'YYYY-MM-DD') AS deposit_paid_at FROM applications WHERE user_id=${id}`,
  query`SELECT * FROM application_tasks WHERE user_id=${id}`,
  query`SELECT * FROM notifications WHERE user_id=${id}`,
  query`SELECT * FROM conversations WHERE user_id=${id}`,
  query`SELECT * FROM messages WHERE user_id=${id}`,
  query`SELECT timezone,locale,email_notifications,theme FROM user_preferences WHERE user_id=${id}`,
  query`SELECT * FROM student_cvs WHERE user_id=${id}`,
  query`SELECT * FROM student_cv_versions WHERE user_id=${id}`,
  query`SELECT * FROM research_items WHERE user_id=${id} ORDER BY added_at`,
  query`SELECT * FROM saved_searches WHERE user_id=${id} ORDER BY created_at`,
  query`SELECT * FROM study_budgets WHERE user_id=${id} ORDER BY created_at`,
  query`SELECT i.* FROM study_budget_items i JOIN study_budgets b ON b.id=i.budget_id WHERE b.user_id=${id} ORDER BY i.created_at`,
  query`SELECT * FROM test_plans WHERE user_id=${id} ORDER BY created_at`,
  query`SELECT s.* FROM test_study_sessions s JOIN test_plans p ON p.id=s.test_plan_id WHERE p.user_id=${id} ORDER BY s.created_at`,
  query`SELECT * FROM pathfinder_preferences WHERE user_id=${id}`,
  query`SELECT * FROM pathfinder_recommendations WHERE user_id=${id} ORDER BY created_at`,
  query`SELECT * FROM comparison_items WHERE user_id=${id} ORDER BY created_at`,
  query`SELECT id,milestone_key,title,description,module_path,sort_order,source_url,due_date,status,is_custom,created_at,updated_at FROM pathfinder_milestones WHERE user_id=${id} ORDER BY sort_order,created_at`,
  query`SELECT provider,model,input_tokens,output_tokens,total_tokens,status,error_code,created_at FROM ai_usage_events WHERE user_id=${id} ORDER BY created_at`,
 ]);
 const [pathfinderTasks,pathfinderTaskDependencies,pathfinderTaskEvents,pathfinderTaskDocuments]=await Promise.all([
  query`SELECT * FROM pathfinder_tasks WHERE user_id=${id} ORDER BY stage_order,due_date NULLS LAST,created_at`,
  query`SELECT * FROM pathfinder_task_dependencies WHERE user_id=${id} ORDER BY created_at`,
  query`SELECT id,task_id,event_type,from_status,to_status,changes,created_at FROM pathfinder_task_events WHERE user_id=${id} ORDER BY id`,
  query`SELECT attachment.task_id,attachment.document_id,document.file_name,document.category,document.sha256,attachment.created_at FROM pathfinder_task_documents attachment JOIN student_documents document ON document.id=attachment.document_id AND document.user_id=attachment.user_id WHERE attachment.user_id=${id} ORDER BY attachment.created_at`,
 ]);
 const [documents,documentVersions,extractions,writings,writingVersions,applicationDocuments,applicationEvents,readiness]=await Promise.all([
  query`SELECT id,file_name,category,mime_type,size_bytes,sha256,expires_at,deleted_at,created_at,updated_at FROM student_documents WHERE user_id=${id}`,
  query`SELECT v.id,v.document_id,v.file_name,v.mime_type,v.size_bytes,v.sha256,v.created_at FROM student_document_versions v WHERE v.user_id=${id}`,
  query`SELECT e.id,e.document_id,e.provider,e.status,e.fields,e.confidence,e.uncertainties,e.provenance,e.confirmed_at,e.created_at FROM document_extractions e WHERE e.user_id=${id}`,
  query`SELECT * FROM writing_documents WHERE user_id=${id}`,
  query`SELECT * FROM writing_versions WHERE user_id=${id}`,
  query`SELECT * FROM application_documents WHERE user_id=${id}`,
  query`SELECT * FROM application_events WHERE user_id=${id} ORDER BY created_at`,
  query`SELECT * FROM readiness_assessments WHERE user_id=${id} ORDER BY created_at DESC`,
 ]);
 const [workspaceMemberships,workspaceConsents,workspaceInvitations,studentInstitutionEnquiries]=await Promise.all([
  query`SELECT w.id AS workspace_id,w.name,w.workspace_type,w.status,m.role,m.status AS membership_status,m.created_at FROM workspace_memberships m JOIN customer_workspaces w ON w.id=m.workspace_id WHERE m.user_id=${id} ORDER BY m.created_at`,
  query`SELECT id,workspace_id,action,scopes,notice_version,notice_sha256,supersedes_consent_id,created_at FROM workspace_student_consent_ledger WHERE student_user_id=${id} ORDER BY sequence_no`,
  query`SELECT id,workspace_id,email,membership_role,status,expires_at,accepted_at,created_at FROM workspace_invitations WHERE invited_by=${id} ORDER BY created_at`,
  query`SELECT e.id,e.workspace_id,w.name AS workspace_name,e.programme_id,p.title AS programme_title,e.message,e.status,a.status AS application_status,e.created_at,e.updated_at FROM workspace_institution_enquiries e JOIN customer_workspaces w ON w.id=e.workspace_id LEFT JOIN workspace_institution_programmes p ON p.workspace_id=e.workspace_id AND p.id=e.programme_id LEFT JOIN workspace_institution_applications a ON a.workspace_id=e.workspace_id AND a.enquiry_id=e.id WHERE e.created_by=${id} AND e.source='student_portal' ORDER BY e.created_at`,
 ]);
 const [predeparturePlan,predepartureTasks,predepartureTaskEvents,emergencyContacts,visaCases,visaChecklistItems,visaCaseEvents]=await Promise.all([
  query`SELECT * FROM student_predeparture_plans WHERE user_id=${id}`,
  query`SELECT * FROM student_predeparture_tasks WHERE user_id=${id} ORDER BY created_at`,
  query`SELECT e.* FROM student_predeparture_task_events e JOIN student_predeparture_tasks t ON t.id=e.task_id AND t.user_id=e.user_id WHERE e.user_id=${id} ORDER BY e.id`,
  query`SELECT * FROM student_emergency_contacts WHERE user_id=${id} ORDER BY created_at`,
  query`SELECT * FROM student_visa_cases WHERE user_id=${id} ORDER BY created_at`,
  query`SELECT * FROM student_visa_checklist_items WHERE user_id=${id} ORDER BY created_at`,
  query`SELECT * FROM student_visa_case_events WHERE user_id=${id} ORDER BY id`,
 ]);
 res.json({exportedAt:new Date().toISOString(),user:user[0],profile:profile[0]??null,onboarding:onboarding[0]??null,goals,subjects,skills,achievements,savedOpportunities:saved,eligibility,applications,tasks,notifications,conversations,messages,preferences:preferences[0]??null,cvs,cvVersions,researchItems,savedSearches,studyBudgets,studyBudgetItems,testPlans,testStudySessions,pathfinderPreferences:pathfinderPreferences[0]??null,pathfinderRecommendations,comparisonItems,pathfinderMilestones,pathfinderTasks,pathfinderTaskDependencies,pathfinderTaskEvents,pathfinderTaskDocuments,aiUsageEvents,documents,documentVersions,extractions,writings,writingVersions,applicationDocuments,applicationEvents,readiness,workspaceMemberships,workspaceConsents,workspaceInvitations,studentInstitutionEnquiries,studentJourney:{predeparturePlan:predeparturePlan[0]??null,predepartureTasks,predepartureTaskEvents,emergencyContacts,visaCases,visaChecklistItems,visaCaseEvents}});
}));
router.delete('/',requireCsrf,asyncRoute(async(req,res)=>{const p=z.object({confirmEmail:z.string().email()}).safeParse(req.body);if(!p.success||p.data.confirmEmail.toLowerCase()!==req.user!.email)throw badRequest('Enter your account email to confirm deletion.');const client=await pool.connect();let inTransaction=false;try{await client.query('BEGIN');inTransaction=true;await client.query("SELECT set_config('proofpath.task_history_cascade','on',true)");const redacted=await client.query(`UPDATE workspace_institution_enquiries SET contact_name='Deleted student',contact_email=NULL,country_code=NULL,message='',contact_permission='do_not_contact',created_by=NULL,updated_at=now() WHERE created_by=$1 AND source='student_portal' RETURNING workspace_id,id`,[req.user!.id]);for(const row of redacted.rows)await client.query(`INSERT INTO workspace_events(workspace_id,actor_id,event_type,target_type,target_id,metadata) VALUES($1,$2,'institution.student_enquiry.personal_data_erased','institution_enquiry',$3,'{"contact_details_erased":true}'::jsonb)`,[row.workspace_id,req.user!.id,row.id]);await client.query("INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'account.deleted','user',$1,'{}'::jsonb)",[req.user!.id]);await client.query('INSERT INTO data_deletion_evidence(subject_type,subject_id_hash,scope,evidence,actor_id) VALUES($1,$2,$3,$4::jsonb,$5)',['user',sha256(req.user!.id),'self_service_account',JSON.stringify({method:'user_requested',cascaded:true,objectDeletionQueued:true}),req.user!.id]);const deleted=await client.query('DELETE FROM users WHERE id=$1 RETURNING id',[req.user!.id]);if(!deleted.rowCount)throw badRequest('Account could not be deleted.');await client.query('COMMIT');inTransaction=false;}catch(error){if(inTransaction)await client.query('ROLLBACK');throw error;}finally{client.release();}clearSessionCookies(res);res.status(204).end();}));
export default router;
