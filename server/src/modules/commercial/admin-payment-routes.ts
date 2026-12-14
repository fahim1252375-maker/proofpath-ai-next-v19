import { Router } from 'express';
import { pool } from '../../../db/index.js';
import { requireAdmin } from '../../auth.js';
import { asyncRoute } from '../../lib.js';

const router=Router();router.use(requireAdmin);
router.get('/',asyncRoute(async(req,res)=>{
  const limit=Math.max(1,Math.min(100,Number(req.query.limit)||50));
  const [rows,summary]=await Promise.all([
    pool.query(`SELECT t.id,t.user_id,t.plan_code,t.provider,t.provider_reference,t.status,t.transaction_type,t.amount,btrim(t.currency) AS currency,t.invoice_number,t.occurred_at,t.created_at,
      s.status AS checkout_status,s.transaction_reference,s.order_reference,s.expires_at,i.status AS invoice_status,i.issued_at
      FROM billing_transactions t LEFT JOIN payment_checkout_sessions s ON s.transaction_id=t.id LEFT JOIN payment_invoices i ON i.transaction_id=t.id
      ORDER BY t.created_at DESC LIMIT $1`,[limit]),
    pool.query(`SELECT status,count(*)::int AS count FROM billing_transactions GROUP BY status ORDER BY status`),
  ]);
  res.setHeader('Cache-Control','private, no-store');res.json({transactions:rows.rows,statusCounts:summary.rows,limit,environment:'sandbox-only',refundExecution:'unavailable; no payment provider refund integration is enabled'});
}));
export default router;
