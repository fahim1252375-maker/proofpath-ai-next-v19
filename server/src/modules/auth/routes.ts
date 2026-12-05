import { Router } from 'express';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { asyncRoute, badRequest, hashPassword, query, randomToken, sha256, verifyPassword } from '../../lib.js';
import { clearSessionCookies, csrfCookieOptions, requireAuth, requireCsrf, setSessionCookies } from '../../auth.js';

const router=Router();
const credentials=z.object({email:z.string().trim().email().max(254),password:z.string().min(8).max(128)});
const authLimit=rateLimit({windowMs:15*60_000,limit:12,standardHeaders:true,legacyHeaders:false,message:{error:{code:'RATE_LIMITED',message:'Too many authentication attempts. Try again later.'}}});
const ttlHours=Math.max(1,Math.min(720,Number(process.env.SESSION_TTL_HOURS)||168));

router.get('/csrf',asyncRoute(async(req,res)=>{
  let csrf=req.cookies?.pp_csrf as string|undefined;
  if(req.sessionId&&req.sessionCsrfHash&&(!csrf||sha256(csrf)!==req.sessionCsrfHash)){
    csrf=randomToken(); await query`UPDATE sessions SET csrf_hash=${sha256(csrf)} WHERE id=${req.sessionId}`;
  }
  if(!csrf)csrf=randomToken();
  res.cookie('pp_csrf',csrf,{...csrfCookieOptions,maxAge:ttlHours*3600_000});res.json({csrfToken:csrf});
}));
router.get('/me',asyncRoute(async(req,res)=>{
  if(!req.user)return res.json({user:null});
  const rows=await query`SELECT u.id,u.email,u.role,u.age_band,p.display_name,p.country_code,p.city,p.education_level,p.institution,p.graduation_year,p.gpa,p.gpa_scale,o.current_step,o.completed_at FROM users u LEFT JOIN student_profiles p ON p.user_id=u.id LEFT JOIN onboarding_progress o ON o.user_id=u.id WHERE u.id=${req.user.id}`;
  res.json({user:rows[0]??null});
}));
router.post('/register',authLimit,requireCsrf,asyncRoute(async(req,res)=>{
  const parsed=credentials.extend({termsAccepted:z.literal(true)}).safeParse(req.body);
  if(!parsed.success)throw badRequest('Enter a valid email, password of at least 8 characters, and accept the terms.');
  const email=parsed.data.email.toLowerCase();const existing=await query`SELECT id FROM users WHERE email=${email}`;if(existing.length)throw Object.assign(new Error('An account with this email already exists.'),{status:409});
  const passwordHash=await hashPassword(parsed.data.password);
  const inserted=await query<{id:string;email:string;role:string;age_band:string}>`INSERT INTO users(email,password_hash,terms_accepted_at) VALUES(${email},${passwordHash},now()) RETURNING id,email,role,age_band`;
  const user=inserted[0];
  await query`INSERT INTO student_profiles(user_id) VALUES(${user.id})`;
  await query`INSERT INTO onboarding_progress(user_id) VALUES(${user.id})`;
  await query`INSERT INTO user_preferences(user_id) VALUES(${user.id})`;
  const oldToken=req.cookies?.pp_session as string|undefined;if(oldToken)await query`DELETE FROM sessions WHERE token_hash=${sha256(oldToken)}`;
  const token=randomToken(),csrf=randomToken(),expires=new Date(Date.now()+ttlHours*3600_000);
  await query`INSERT INTO sessions(user_id,token_hash,csrf_hash,expires_at) VALUES(${user.id},${sha256(token)},${sha256(csrf)},${expires.toISOString()})`;
  setSessionCookies(res,token,csrf,expires);await query`INSERT INTO audit_events(actor_id,action,target_type,target_id) VALUES(${user.id},'account.registered','user',${user.id})`;
  res.status(201).json({user});
}));
router.post('/login',authLimit,requireCsrf,asyncRoute(async(req,res)=>{
  const parsed=credentials.safeParse(req.body);if(!parsed.success)throw badRequest('Enter a valid email and password.');
  const email=parsed.data.email.toLowerCase();const rows=await query<{id:string;email:string;role:'student'|'admin';age_band:'unknown'|'under_18'|'18_plus';password_hash:string}>`SELECT id,email,role,age_band,password_hash FROM users WHERE email=${email}`;
  const row=rows[0];if(!row||!(await verifyPassword(parsed.data.password,row.password_hash)))throw Object.assign(new Error('Email or password is incorrect.'),{status:401});
  const oldToken=req.cookies?.pp_session as string|undefined;if(oldToken)await query`DELETE FROM sessions WHERE token_hash=${sha256(oldToken)}`;
  const token=randomToken(),csrf=randomToken(),expires=new Date(Date.now()+ttlHours*3600_000);
  await query`INSERT INTO sessions(user_id,token_hash,csrf_hash,expires_at) VALUES(${row.id},${sha256(token)},${sha256(csrf)},${expires.toISOString()})`;
  setSessionCookies(res,token,csrf,expires);await query`UPDATE users SET updated_at=now() WHERE id=${row.id}`;
  res.json({user:{id:row.id,email:row.email,role:row.role,age_band:row.age_band}});
}));
router.post('/logout',requireCsrf,asyncRoute(async(req,res)=>{if(req.cookies?.pp_session)await query`DELETE FROM sessions WHERE token_hash=${sha256(String(req.cookies.pp_session))}`;clearSessionCookies(res);res.status(204).end();}));
router.post('/change-password',requireAuth,requireCsrf,asyncRoute(async(req,res)=>{const parsed=z.object({currentPassword:z.string().min(8),newPassword:z.string().min(8).max(128)}).safeParse(req.body);if(!parsed.success)throw badRequest('Enter a valid current and new password.');const rows=await query<{password_hash:string}>`SELECT password_hash FROM users WHERE id=${req.user!.id}`;if(!(await verifyPassword(parsed.data.currentPassword,rows[0].password_hash)))throw Object.assign(new Error('Current password is incorrect.'),{status:401});const hash=await hashPassword(parsed.data.newPassword);await query`UPDATE users SET password_hash=${hash},updated_at=now() WHERE id=${req.user!.id}`;await query`DELETE FROM sessions WHERE user_id=${req.user!.id} AND id<>${req.sessionId!}`;res.json({ok:true});}));
export default router;
