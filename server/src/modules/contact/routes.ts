import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { asyncRoute, badRequest, notFound, query, requireUuid } from '../../lib.js';
import { requireCsrf } from '../../auth.js';

const publicRouter=Router();
const contactLimit=rateLimit({windowMs:15*60_000,limit:5,standardHeaders:true,legacyHeaders:false,message:{error:{code:'RATE_LIMITED',message:'Too many messages were submitted. Please try again later.'}}});
const submission=z.object({name:z.string().trim().min(2).max(120),email:z.string().trim().email().max(254),category:z.enum(['product','account','privacy','feedback']),subject:z.string().trim().min(3).max(160),message:z.string().trim().min(20).max(3000),privacyAcknowledged:z.literal(true)});

publicRouter.post('/',contactLimit,requireCsrf,asyncRoute(async(req,res)=>{
 const parsed=submission.safeParse(req.body);
 if(!parsed.success)throw badRequest('Complete each field and acknowledge how the message will be handled.');
 const item=parsed.data;
 const rows=await query`INSERT INTO contact_messages(user_id,name,email,category,subject,message,privacy_acknowledged_at) VALUES(${req.user?.id??null},${item.name},${item.email.toLowerCase()},${item.category},${item.subject},${item.message},now()) RETURNING id,created_at,status`;
 if(req.user)await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user.id},'contact.submitted','contact_message',${rows[0].id},${JSON.stringify({category:item.category})}::jsonb)`;
 res.status(201).json({message:{id:rows[0].id,status:rows[0].status,createdAt:rows[0].created_at},delivery:{emailSent:false,storedForReview:true}});
}));

export const adminContactRouter=Router();
adminContactRouter.get('/',asyncRoute(async(req,res)=>{
 const limit=Math.max(1,Math.min(100,Number(req.query.limit)||50));
 const rows=await query`SELECT id,name,email,category,subject,message,status,privacy_acknowledged_at,reviewed_at,created_at FROM contact_messages ORDER BY CASE WHEN status='new' THEN 0 ELSE 1 END,created_at DESC LIMIT ${limit}`;
 res.json({messages:rows});
}));
adminContactRouter.patch('/:id',requireCsrf,asyncRoute(async(req,res)=>{
 const id=requireUuid(req.params.id);const parsed=z.object({status:z.enum(['reviewed','closed'])}).safeParse(req.body);
 if(!parsed.success)throw badRequest('Choose a valid message status.');
 const rows=await query`UPDATE contact_messages SET status=${parsed.data.status},reviewed_by=${req.user!.id},reviewed_at=now() WHERE id=${id} RETURNING id,status,reviewed_at`;
 if(!rows.length)throw notFound('Contact message not found');
 await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},'contact.reviewed','contact_message',${id},${JSON.stringify({status:parsed.data.status})}::jsonb)`;
 res.json({message:rows[0]});
}));
adminContactRouter.delete('/:id',requireCsrf,asyncRoute(async(req,res)=>{
 const id=requireUuid(req.params.id);const rows=await query`DELETE FROM contact_messages WHERE id=${id} RETURNING id`;
 if(!rows.length)throw notFound('Contact message not found');
 await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},'contact.deleted','contact_message',${id},'{}'::jsonb)`;
 res.status(204).end();
}));

export default publicRouter;
