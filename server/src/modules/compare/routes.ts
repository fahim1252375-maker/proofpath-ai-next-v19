import { Router } from 'express';
import { z } from 'zod';
import { asyncRoute, badRequest, notFound, query, requireUuid } from '../../lib.js';
import { requireAuth, requireCsrf } from '../../auth.js';

const router=Router();
router.use(requireAuth);
async function defaultSet(userId:string){
 const rows=await query`INSERT INTO comparison_sets(user_id,name) VALUES(${userId},'My comparison') ON CONFLICT DO NOTHING RETURNING id`;
 if(rows.length)return String(rows[0].id);
 const existing=await query`SELECT id FROM comparison_sets WHERE user_id=${userId} ORDER BY created_at LIMIT 1`;
 if(existing.length)return String(existing[0].id);
 const retry=await query`INSERT INTO comparison_sets(user_id,name) VALUES(${userId},'My comparison') RETURNING id`;
 return String(retry[0].id);
}
async function insertSetItem(setId:string,opportunityId:string){try{await query`INSERT INTO comparison_set_items(comparison_set_id,opportunity_id) VALUES(${setId},${opportunityId}) ON CONFLICT DO NOTHING`;}catch(error){if((error as {code?:string}).code==='23514')throw badRequest('Compare up to four opportunities in a set. Remove one before adding another.');throw error;}}
router.get('/sets',asyncRoute(async(req,res)=>{
 const sets=await query`SELECT id,name,created_at,updated_at FROM comparison_sets WHERE user_id=${req.user!.id} ORDER BY updated_at DESC`;
 const items=sets.length?await query`SELECT i.comparison_set_id,i.opportunity_id AS id,o.title,o.summary,o.category,o.country_code,o.degree_level,o.subject,o.funding_summary,o.deadline,o.application_url,o.verification_status,org.name AS organization_name,i.created_at FROM comparison_set_items i JOIN comparison_sets s ON s.id=i.comparison_set_id JOIN opportunities o ON o.id=i.opportunity_id LEFT JOIN organizations org ON org.id=o.organization_id WHERE s.user_id=${req.user!.id} ORDER BY i.created_at`:[];
 res.json({sets:sets.map(s=>({...s,items:items.filter(i=>i.comparison_set_id===s.id)}))});
}));
router.post('/sets',requireCsrf,asyncRoute(async(req,res)=>{const p=z.object({name:z.string().trim().min(1).max(120)}).safeParse(req.body);if(!p.success)throw badRequest('Provide a comparison name up to 120 characters.');const rows=await query`INSERT INTO comparison_sets(user_id,name) VALUES(${req.user!.id},${p.data.name}) RETURNING id,name,created_at,updated_at`;res.status(201).json({set:{...rows[0],items:[]}});}));
router.patch('/sets/:setId',requireCsrf,asyncRoute(async(req,res)=>{const id=requireUuid(req.params.setId);const p=z.object({name:z.string().trim().min(1).max(120)}).safeParse(req.body);if(!p.success)throw badRequest('Provide a comparison name up to 120 characters.');const rows=await query`UPDATE comparison_sets SET name=${p.data.name},updated_at=now() WHERE id=${id} AND user_id=${req.user!.id} RETURNING id,name,created_at,updated_at`;if(!rows.length)throw notFound('Comparison set not found');res.json({set:rows[0]});}));
router.delete('/sets/:setId',requireCsrf,asyncRoute(async(req,res)=>{const id=requireUuid(req.params.setId);const rows=await query`DELETE FROM comparison_sets WHERE id=${id} AND user_id=${req.user!.id} RETURNING id`;if(!rows.length)throw notFound('Comparison set not found');res.status(204).end();}));
router.put('/sets/:setId/items/:opportunityId',requireCsrf,asyncRoute(async(req,res)=>{const setId=requireUuid(req.params.setId),opportunityId=requireUuid(req.params.opportunityId);const set=await query`SELECT id FROM comparison_sets WHERE id=${setId} AND user_id=${req.user!.id}`;if(!set.length)throw notFound('Comparison set not found');const opportunity=await query`SELECT id FROM opportunities WHERE id=${opportunityId} AND status='published' AND (deadline IS NULL OR deadline>=current_date) AND (expires_at IS NULL OR expires_at>now())`;if(!opportunity.length)throw notFound('Published opportunity not found');const count=await query`SELECT count(*)::int AS count FROM comparison_set_items WHERE comparison_set_id=${setId}`;const already=await query`SELECT opportunity_id FROM comparison_set_items WHERE comparison_set_id=${setId} AND opportunity_id=${opportunityId}`;if(!already.length&&Number(count[0]?.count??0)>=4)throw badRequest('Compare up to four opportunities in a set. Remove one before adding another.');await insertSetItem(setId,opportunityId);await query`UPDATE comparison_sets SET updated_at=now() WHERE id=${setId} AND user_id=${req.user!.id}`;res.json({added:true,setId});}));
router.delete('/sets/:setId/items/:opportunityId',requireCsrf,asyncRoute(async(req,res)=>{const setId=requireUuid(req.params.setId),opportunityId=requireUuid(req.params.opportunityId);const rows=await query`DELETE FROM comparison_set_items i USING comparison_sets s WHERE i.comparison_set_id=s.id AND s.id=${setId} AND s.user_id=${req.user!.id} AND i.opportunity_id=${opportunityId} RETURNING i.opportunity_id`;if(!rows.length)throw notFound('Comparison item not found');res.status(204).end();}));
router.get('/',asyncRoute(async(req,res)=>{
 const id=await defaultSet(req.user!.id);
 const items=await query`SELECT o.id,o.title,o.summary,o.category,o.country_code,o.degree_level,o.subject,o.funding_summary,o.deadline,o.application_url,o.verification_status,org.name AS organization_name,(SELECT count(*)::int FROM opportunity_sources s WHERE s.opportunity_id=o.id) AS source_count FROM comparison_set_items c JOIN opportunities o ON o.id=c.opportunity_id LEFT JOIN organizations org ON org.id=o.organization_id JOIN comparison_sets cs ON cs.id=c.comparison_set_id WHERE c.comparison_set_id=${id} AND cs.user_id=${req.user!.id} AND o.status='published' AND (o.deadline IS NULL OR o.deadline>=current_date) AND (o.expires_at IS NULL OR o.expires_at>now()) ORDER BY c.created_at`;
 res.json({items,setId:id});
}));
router.put('/:id',requireCsrf,asyncRoute(async(req,res)=>{
 const id=requireUuid(req.params.id),setId=await defaultSet(req.user!.id);
 const exists=await query`SELECT id FROM opportunities WHERE id=${id} AND status='published' AND (deadline IS NULL OR deadline>=current_date) AND (expires_at IS NULL OR expires_at>now())`;
 if(!exists.length)throw notFound('Published opportunity not found');
 const count=await query`SELECT count(*)::int AS count FROM comparison_set_items WHERE comparison_set_id=${setId}`;
 const already=await query`SELECT opportunity_id FROM comparison_set_items WHERE comparison_set_id=${setId} AND opportunity_id=${id}`;
 if(!already.length&&Number(count[0]?.count??0)>=4)throw badRequest('Compare up to four opportunities in a set. Remove one before adding another.');
 await insertSetItem(setId,id);
 await query`UPDATE comparison_sets SET updated_at=now() WHERE id=${setId}`;
 res.json({added:true,setId});
}));
router.delete('/:id',requireCsrf,asyncRoute(async(req,res)=>{const id=requireUuid(req.params.id);await query`DELETE FROM comparison_set_items i USING comparison_sets s WHERE i.comparison_set_id=s.id AND s.user_id=${req.user!.id} AND i.opportunity_id=${id}`;await query`DELETE FROM comparison_items WHERE user_id=${req.user!.id} AND opportunity_id=${id}`;res.status(204).end();}));
export default router;
