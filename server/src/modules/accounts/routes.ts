import { Router } from 'express';
import { z } from 'zod';
import { asyncRoute, badRequest, query } from '../../lib.js';
import { requireAuth, requireCsrf, clearSessionCookies } from '../../auth.js';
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
  query`SELECT * FROM applications WHERE user_id=${id}`,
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
 const [workspaceMemberships,workspaceConsents,workspaceInvitations]=await Promise.all([
  query`SELECT w.id AS workspace_id,w.name,w.workspace_type,w.status,m.role,m.status AS membership_status,m.created_at FROM workspace_memberships m JOIN customer_workspaces w ON w.id=m.workspace_id WHERE m.user_id=${id} ORDER BY m.created_at`,
  query`SELECT id,workspace_id,action,scopes,notice_version,notice_sha256,supersedes_consent_id,created_at FROM workspace_student_consent_ledger WHERE student_user_id=${id} ORDER BY sequence_no`,
  query`SELECT id,workspace_id,email,membership_role,status,expires_at,accepted_at,created_at FROM workspace_invitations WHERE invited_by=${id} ORDER BY created_at`,
 ]);
 res.json({exportedAt:new Date().toISOString(),user:user[0],profile:profile[0]??null,onboarding:onboarding[0]??null,goals,subjects,skills,achievements,savedOpportunities:saved,eligibility,applications,tasks,notifications,conversations,messages,preferences:preferences[0]??null,cvs,cvVersions,researchItems,savedSearches,studyBudgets,studyBudgetItems,testPlans,testStudySessions,pathfinderPreferences:pathfinderPreferences[0]??null,pathfinderRecommendations,comparisonItems,pathfinderMilestones,aiUsageEvents,documents,documentVersions,extractions,writings,writingVersions,applicationDocuments,applicationEvents,readiness,workspaceMemberships,workspaceConsents,workspaceInvitations});
}));
router.delete('/',requireCsrf,asyncRoute(async(req,res)=>{const p=z.object({confirmEmail:z.string().email()}).safeParse(req.body);if(!p.success||p.data.confirmEmail.toLowerCase()!==req.user!.email)throw badRequest('Enter your account email to confirm deletion.');await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},'account.deleted','user',${req.user!.id},'{}'::jsonb)`;await query`DELETE FROM users WHERE id=${req.user!.id}`;clearSessionCookies(res);res.status(204).end();}));
export default router;
