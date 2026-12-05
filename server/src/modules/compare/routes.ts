import { Router } from 'express';
import { asyncRoute, badRequest, notFound, query, requireUuid } from '../../lib.js';
import { requireAuth, requireCsrf } from '../../auth.js';

const router=Router();

router.get('/',requireAuth,asyncRoute(async(req,res)=>{
 const items=await query`SELECT o.id,o.title,o.summary,o.category,o.country_code,o.degree_level,o.subject,o.funding_summary,o.deadline,o.application_url,o.verification_status,org.name AS organization_name,(SELECT count(*)::int FROM opportunity_sources s WHERE s.opportunity_id=o.id) AS source_count FROM comparison_items c JOIN opportunities o ON o.id=c.opportunity_id LEFT JOIN organizations org ON org.id=o.organization_id WHERE c.user_id=${req.user!.id} AND o.status='published' AND (o.deadline IS NULL OR o.deadline>=current_date) AND (o.expires_at IS NULL OR o.expires_at>now()) ORDER BY c.created_at`;
 res.json({items});
}));

router.put('/:id',requireAuth,requireCsrf,asyncRoute(async(req,res)=>{
 const id=requireUuid(req.params.id);
 const inserted=await query`INSERT INTO comparison_items(user_id,opportunity_id) SELECT ${req.user!.id},o.id FROM opportunities o WHERE o.id=${id} AND o.status='published' AND (o.deadline IS NULL OR o.deadline>=current_date) AND (o.expires_at IS NULL OR o.expires_at>now()) AND (SELECT count(*) FROM comparison_items WHERE user_id=${req.user!.id})<4 ON CONFLICT DO NOTHING RETURNING opportunity_id`;
 if(!inserted.length){
  const exists=await query`SELECT id FROM opportunities WHERE id=${id} AND status='published' AND (deadline IS NULL OR deadline>=current_date) AND (expires_at IS NULL OR expires_at>now())`;
  if(!exists.length)throw notFound('Published opportunity not found');
  const current=await query`SELECT count(*)::int AS count FROM comparison_items WHERE user_id=${req.user!.id}`;
  const already=await query`SELECT opportunity_id FROM comparison_items WHERE user_id=${req.user!.id} AND opportunity_id=${id}`;
  if(!already.length&&Number(current[0]?.count??0)>=4)throw badRequest('Compare up to four opportunities at a time. Remove one before adding another.');
 }
 res.json({added:true});
}));

router.delete('/:id',requireAuth,requireCsrf,asyncRoute(async(req,res)=>{
 const id=requireUuid(req.params.id);
 await query`DELETE FROM comparison_items WHERE user_id=${req.user!.id} AND opportunity_id=${id}`;
 res.status(204).end();
}));

export default router;
