import { Router } from 'express';import { asyncRoute,notFound,query,requireUuid } from '../../lib.js';import { requireAuth,requireCsrf } from '../../auth.js';
const router=Router();router.use(requireAuth);
router.get('/',asyncRoute(async(req,res)=>{const rows=await query`SELECT * FROM notifications WHERE user_id=${req.user!.id} ORDER BY created_at DESC LIMIT 100`;res.json({notifications:rows});}));
router.patch('/:id/read',requireCsrf,asyncRoute(async(req,res)=>{const id=requireUuid(req.params.id);const rows=await query`UPDATE notifications SET read_at=coalesce(read_at,now()) WHERE id=${id} AND user_id=${req.user!.id} RETURNING *`;if(!rows.length)throw notFound('Notification not found');res.json({notification:rows[0]});}));
export default router;
