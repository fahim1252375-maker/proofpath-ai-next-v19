import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../../db/index.js';
import { requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, notFound, requireUuid } from '../../lib.js';

const router=Router();
router.use(requireAuth);
const priority=z.enum(['low','normal','high']);
const uuid=z.string().uuid().nullable().optional();
const dueAt=z.string().datetime({offset:true}).nullable().optional();
const createSchema=z.object({
 title:z.string().trim().min(1).max(240),description:z.string().trim().max(1000).optional(),dueAt,
 priority:priority.default('normal'),applicationId:uuid,pathwayId:uuid,scholarshipId:uuid,personalOpportunityId:uuid,
}).strict();
const updateSchema=z.object({
 title:z.string().trim().min(1).max(240).optional(),description:z.string().trim().max(1000).optional(),dueAt,
 priority:priority.optional(),completed:z.boolean().optional(),applicationId:uuid,pathwayId:uuid,scholarshipId:uuid,personalOpportunityId:uuid,
}).strict().refine(value=>Object.keys(value).length>0);
const state=(row:any)=>({title:row.title,description:row.description,due_at:row.due_at,priority:row.priority,completed_at:row.completed_at,application_id:row.application_id,pathway_id:row.pathway_id,scholarship_id:row.scholarship_id,personal_opportunity_id:row.personal_opportunity_id});
async function validateLinks(client:any,userId:string,links:{applicationId?:string|null;pathwayId?:string|null;scholarshipId?:string|null;personalOpportunityId?:string|null}){
 if(links.applicationId){const result=await client.query('SELECT id FROM applications WHERE id=$1 AND user_id=$2 AND archived_at IS NULL FOR SHARE',[links.applicationId,userId]);if(!result.rowCount)throw notFound('Application not found.');}
 if(links.pathwayId){const result=await client.query("SELECT id FROM study_pathways WHERE id=$1 AND user_id=$2 AND status<>'archived' FOR SHARE",[links.pathwayId,userId]);if(!result.rowCount)throw notFound('Study pathway not found.');}
 if(links.scholarshipId){const result=await client.query("SELECT id FROM scholarships WHERE id=$1 AND status='published' FOR SHARE",[links.scholarshipId]);if(!result.rowCount)throw notFound('Published scholarship not found.');}
 if(links.personalOpportunityId){const result=await client.query("SELECT id FROM personal_opportunities WHERE id=$1 AND user_id=$2 AND personal_status<>'archived' FOR SHARE",[links.personalOpportunityId,userId]);if(!result.rowCount)throw notFound('Personal opportunity not found.');}
}
async function record(client:any,userId:string,taskId:string,eventType:string,before:unknown,after:unknown){
 await client.query('INSERT INTO application_task_events(user_id,task_id,event_type,before_state,after_state) VALUES($1,$2,$3,$4::jsonb,$5::jsonb)',[userId,taskId,eventType,JSON.stringify(before??{}),JSON.stringify(after??{})]);
}

router.get('/options',asyncRoute(async(req,res)=>{
 const [applications,pathways,scholarships,personalOpportunities]=await Promise.all([
  pool.query(`SELECT a.id,COALESCE(u.official_name,o.title,p.title,personal.opportunity_name,a.programme_name,'Application plan') AS title,a.status
   FROM applications a LEFT JOIN universities u ON u.id=a.university_id AND u.status='published' LEFT JOIN opportunities o ON o.id=a.opportunity_id AND o.status='published' LEFT JOIN study_pathways p ON p.id=a.pathway_id AND p.user_id=a.user_id LEFT JOIN personal_opportunities personal ON personal.id=a.personal_opportunity_id AND personal.user_id=a.user_id
   WHERE a.user_id=$1 AND a.archived_at IS NULL ORDER BY a.updated_at DESC LIMIT 100`,[req.user!.id]),
  pool.query("SELECT id,title,status FROM study_pathways WHERE user_id=$1 AND status<>'archived' ORDER BY updated_at DESC LIMIT 100",[req.user!.id]),
  pool.query(`SELECT s.id,s.title,s.organization FROM student_scholarship_shortlist saved JOIN scholarships s ON s.id=saved.scholarship_id WHERE saved.user_id=$1 AND s.status='published' ORDER BY s.title LIMIT 100`,[req.user!.id]),
  pool.query("SELECT id,kind,opportunity_name,personal_status FROM personal_opportunities WHERE user_id=$1 AND personal_status<>'archived' ORDER BY updated_at DESC LIMIT 150",[req.user!.id]),
 ]);
 res.json({applications:applications.rows,pathways:pathways.rows,scholarships:scholarships.rows,personalOpportunities:personalOpportunities.rows});
}));

router.get('/',asyncRoute(async(req,res)=>{
 const view=typeof req.query.view==='string'?req.query.view:'open';
 if(!['open','today','overdue','upcoming','completed','all'].includes(view))throw badRequest('Choose a valid task view.');
 const date=typeof req.query.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(req.query.date)?req.query.date:null;
 const search=typeof req.query.q==='string'?req.query.q.trim().slice(0,100):'';
 const rows=await pool.query(`SELECT t.id,t.title,t.description,t.due_at,t.priority,t.completed_at,t.created_at,t.updated_at,
   t.application_id,t.pathway_id,t.scholarship_id,t.personal_opportunity_id,
   COALESCE(o.title,u.official_name,path.title,personal.opportunity_name,a.programme_name,'') AS application_title,
   path.title AS pathway_title,s.title AS scholarship_title,personal.opportunity_name AS personal_opportunity_title,
   CASE WHEN t.completed_at IS NOT NULL THEN 'completed' WHEN t.due_at IS NULL THEN 'undated' WHEN t.due_at < now() THEN 'overdue' WHEN t.due_at::date=current_date THEN 'today' ELSE 'upcoming' END AS task_bucket
  FROM application_tasks t
  LEFT JOIN applications a ON a.id=t.application_id AND a.user_id=t.user_id AND a.archived_at IS NULL
  LEFT JOIN opportunities o ON o.id=a.opportunity_id AND o.status='published'
  LEFT JOIN universities u ON u.id=a.university_id AND u.status='published'
  LEFT JOIN study_pathways path ON path.id=t.pathway_id AND path.user_id=t.user_id AND path.status<>'archived'
  LEFT JOIN scholarships s ON s.id=t.scholarship_id AND s.status='published'
  LEFT JOIN personal_opportunities personal ON personal.id=t.personal_opportunity_id AND personal.user_id=t.user_id AND personal.personal_status<>'archived'
  WHERE t.user_id=$1 AND t.archived_at IS NULL
   AND ($2='all' OR ($2='open' AND t.completed_at IS NULL) OR ($2='completed' AND t.completed_at IS NOT NULL)
     OR ($2='today' AND t.completed_at IS NULL AND t.due_at >= COALESCE($3::date,current_date) AND t.due_at < COALESCE($3::date,current_date)+interval '1 day')
     OR ($2='overdue' AND t.completed_at IS NULL AND t.due_at < COALESCE($3::date,current_date))
     OR ($2='upcoming' AND t.completed_at IS NULL AND t.due_at >= COALESCE($3::date,current_date)+interval '1 day'))
   AND ($4='' OR t.title ILIKE '%'||$4||'%' OR t.description ILIKE '%'||$4||'%')
  ORDER BY t.completed_at NULLS FIRST,t.due_at NULLS LAST,CASE t.priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END,t.created_at DESC LIMIT 200`,[req.user!.id,view,date,search]);
 res.json({tasks:rows.rows,view});
}));

router.post('/',requireCsrf,asyncRoute(async(req,res)=>{
 const parsed=createSchema.safeParse(req.body);if(!parsed.success)throw badRequest('Enter a task title and valid task details.');const x=parsed.data;
 const client=await pool.connect();let inTransaction=false;
 try{await client.query('BEGIN');inTransaction=true;await validateLinks(client,req.user!.id,x);
  const inserted=await client.query(`INSERT INTO application_tasks(user_id,application_id,pathway_id,scholarship_id,personal_opportunity_id,title,description,due_at,priority)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,[req.user!.id,x.applicationId??null,x.pathwayId??null,x.scholarshipId??null,x.personalOpportunityId??null,x.title,x.description??'',x.dueAt??null,x.priority]);
  const task=inserted.rows[0];await record(client,req.user!.id,task.id,'task.created',{},state(task));await client.query('COMMIT');inTransaction=false;res.status(201).json({task});
 }catch(error){if(inTransaction)await client.query('ROLLBACK');throw error;}finally{client.release();}
}));

router.get('/:id/history',asyncRoute(async(req,res)=>{
 const id=requireUuid(req.params.id);const owned=await pool.query('SELECT id FROM application_tasks WHERE id=$1 AND user_id=$2',[id,req.user!.id]);if(!owned.rowCount)throw notFound('Task not found.');
 const rows=await pool.query('SELECT id,event_type,before_state,after_state,created_at FROM application_task_events WHERE task_id=$1 AND user_id=$2 ORDER BY created_at DESC,id DESC LIMIT 100',[id,req.user!.id]);res.json({events:rows.rows});
}));

router.patch('/:id',requireCsrf,asyncRoute(async(req,res)=>{
 const id=requireUuid(req.params.id);const parsed=updateSchema.safeParse(req.body);if(!parsed.success)throw badRequest('Enter a valid task update.');const x=parsed.data;const client=await pool.connect();let inTransaction=false;
 try{await client.query('BEGIN');inTransaction=true;const found=await client.query('SELECT * FROM application_tasks WHERE id=$1 AND user_id=$2 AND archived_at IS NULL FOR UPDATE',[id,req.user!.id]);if(!found.rowCount)throw notFound('Task not found.');const before=found.rows[0];
  const links={applicationId:x.applicationId===undefined?before.application_id:x.applicationId,pathwayId:x.pathwayId===undefined?before.pathway_id:x.pathwayId,scholarshipId:x.scholarshipId===undefined?before.scholarship_id:x.scholarshipId,personalOpportunityId:x.personalOpportunityId===undefined?before.personal_opportunity_id:x.personalOpportunityId};await validateLinks(client,req.user!.id,links);
  const completedAt=x.completed===undefined?before.completed_at:x.completed?(before.completed_at??new Date().toISOString()):null;
  const updated=await client.query(`UPDATE application_tasks SET title=$1,description=$2,due_at=$3,priority=$4,completed_at=$5,application_id=$6,pathway_id=$7,scholarship_id=$8,personal_opportunity_id=$9,updated_at=now()
    WHERE id=$10 AND user_id=$11 RETURNING *`,[x.title??before.title,x.description??before.description,x.dueAt===undefined?before.due_at:x.dueAt??null,x.priority??before.priority,completedAt,links.applicationId,links.pathwayId,links.scholarshipId,links.personalOpportunityId,id,req.user!.id]);
  const after=updated.rows[0],beforeState=state(before),afterState=state(after);const changed=JSON.stringify(beforeState)!==JSON.stringify(afterState);
  if(changed){let eventType='task.updated';if(!before.completed_at&&after.completed_at)eventType='task.completed';else if(before.completed_at&&!after.completed_at)eventType='task.reopened';else if(before.due_at&&after.due_at&&new Date(after.due_at)>new Date(before.due_at))eventType='task.postponed';await record(client,req.user!.id,id,eventType,beforeState,afterState);}
  await client.query('COMMIT');inTransaction=false;res.json({task:after});
 }catch(error){if(inTransaction)await client.query('ROLLBACK');throw error;}finally{client.release();}
}));

router.delete('/:id',requireCsrf,asyncRoute(async(req,res)=>{
 const id=requireUuid(req.params.id);const client=await pool.connect();let inTransaction=false;
 try{await client.query('BEGIN');inTransaction=true;const found=await client.query('SELECT * FROM application_tasks WHERE id=$1 AND user_id=$2 AND archived_at IS NULL FOR UPDATE',[id,req.user!.id]);if(!found.rowCount)throw notFound('Task not found.');const before=state(found.rows[0]);const archived=await client.query('UPDATE application_tasks SET archived_at=now(),updated_at=now() WHERE id=$1 AND user_id=$2 RETURNING *',[id,req.user!.id]);await record(client,req.user!.id,id,'task.archived',before,{...before,archived_at:archived.rows[0].archived_at});await client.query('COMMIT');inTransaction=false;res.status(204).end();}
 catch(error){if(inTransaction)await client.query('ROLLBACK');throw error;}finally{client.release();}
}));

export default router;
