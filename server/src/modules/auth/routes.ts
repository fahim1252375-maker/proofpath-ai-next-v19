import { Router } from 'express';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { asyncRoute, badRequest, hashPassword, query, randomToken, sha256, verifyPassword } from '../../lib.js';
import { clearSessionCookies, csrfCookieOptions, requireAuth, requireCsrf, setSessionCookies } from '../../auth.js';
import { emailProviderState, emailTemplate, sendTransactionalEmail } from './email.js';

const router=Router();
const credentials=z.object({email:z.string().trim().email().max(254),password:z.string().min(8).max(128)});
const authLimit=rateLimit({windowMs:15*60_000,limit:12,standardHeaders:true,legacyHeaders:false,message:{error:{code:'RATE_LIMITED',message:'Too many authentication attempts. Try again later.'}}});
const ttlHours=Math.max(1,Math.min(720,Number(process.env.SESSION_TTL_HOURS)||168));
const tokenTtlMinutes=Math.max(10,Math.min(120,Number(process.env.AUTH_TOKEN_TTL_MINUTES)||30));
const publicAuthMessage='If the account exists, instructions will be sent by the configured provider.';
const appUrl=(process.env.PUBLIC_APP_URL??'http://127.0.0.1:3001').replace(/\/$/,'');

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
  const rows=await query`SELECT u.id,u.email,u.role,u.age_band,u.email_verified_at,p.display_name,p.country_code,p.city,p.education_level,p.institution,p.graduation_year,p.gpa,p.gpa_scale,o.current_step,o.completed_at FROM users u LEFT JOIN student_profiles p ON p.user_id=u.id LEFT JOIN onboarding_progress o ON o.user_id=u.id WHERE u.id=${req.user.id}`;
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
  setSessionCookies(res,token,csrf,expires);
  const verificationToken=randomToken();
  await query`INSERT INTO auth_tokens(user_id,token_hash,token_type,expires_at) VALUES(${user.id},${sha256(verificationToken)},'email_verification',now()+(${tokenTtlMinutes}||' minutes')::interval)`;
  const verificationMail=emailTemplate('verification','Verify your ProofPath email',`Verify your ProofPath email: ${appUrl}/verify-email?token=${verificationToken}`);const delivery=await sendTransactionalEmail({to:user.email,...verificationMail});
  await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${user.id},'account.registered','user',${user.id},${JSON.stringify({emailVerificationRequired:true,emailDelivery:delivery.provider})}::jsonb)`;
  res.status(201).json({user:{...user,email_verified_at:null},verification:{required:true,delivery:delivery.provider,configured:delivery.configured}});
}));
router.post('/login',authLimit,requireCsrf,asyncRoute(async(req,res)=>{
  const parsed=credentials.safeParse(req.body);if(!parsed.success)throw badRequest('Enter a valid email and password.');
  const email=parsed.data.email.toLowerCase();const rows=await query<{id:string;email:string;role:'student'|'admin';age_band:'unknown'|'under_18'|'18_plus';password_hash:string}>`SELECT id,email,role,age_band,password_hash FROM users WHERE email=${email} AND account_status='active'`;
  const row=rows[0];if(!row||!(await verifyPassword(parsed.data.password,row.password_hash)))throw Object.assign(new Error('Email or password is incorrect.'),{status:401});
  const oldToken=req.cookies?.pp_session as string|undefined;if(oldToken)await query`DELETE FROM sessions WHERE token_hash=${sha256(oldToken)}`;
  const token=randomToken(),csrf=randomToken(),expires=new Date(Date.now()+ttlHours*3600_000);
  await query`INSERT INTO sessions(user_id,token_hash,csrf_hash,expires_at) VALUES(${row.id},${sha256(token)},${sha256(csrf)},${expires.toISOString()})`;
  setSessionCookies(res,token,csrf,expires);await query`UPDATE users SET updated_at=now() WHERE id=${row.id}`;
  await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${row.id},'account.login','user',${row.id},'{}'::jsonb)`;
  res.json({user:{id:row.id,email:row.email,role:row.role,age_band:row.age_band}});
}));
router.post('/logout',requireCsrf,asyncRoute(async(req,res)=>{if(req.cookies?.pp_session){await query`DELETE FROM sessions WHERE token_hash=${sha256(String(req.cookies.pp_session))}`;if(req.user)await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user.id},'account.logout','user',${req.user.id},'{}'::jsonb)`;}clearSessionCookies(res);res.status(204).end();}));
router.get('/verification-status',requireAuth,asyncRoute(async(req,res)=>{const rows=await query<{email_verified_at:string|null}>`SELECT email_verified_at FROM users WHERE id=${req.user!.id}`;res.json({verified:Boolean(rows[0]?.email_verified_at),emailVerifiedAt:rows[0]?.email_verified_at??null,provider:emailProviderState()});}));
router.post('/verify/request',requireAuth,requireCsrf,authLimit,asyncRoute(async(req,res)=>{const token=randomToken();await query`UPDATE auth_tokens SET consumed_at=now() WHERE user_id=${req.user!.id} AND token_type='email_verification' AND consumed_at IS NULL`;await query`INSERT INTO auth_tokens(user_id,token_hash,token_type,expires_at) VALUES(${req.user!.id},${sha256(token)},'email_verification',now()+(${tokenTtlMinutes}||' minutes')::interval)`;const mail=emailTemplate('verification','Verify your ProofPath email',`Verify your ProofPath email: ${appUrl}/verify-email?token=${token}`);const delivery=await sendTransactionalEmail({to:req.user!.email,...mail});await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},'account.verification_requested','user',${req.user!.id},${JSON.stringify({emailDelivery:delivery.provider,emailDeliveryStatus:delivery.status})}::jsonb)`;res.status(202).json({message:publicAuthMessage,provider:delivery});}));
router.get('/verify-email',asyncRoute(async(req,res)=>{const token=typeof req.query.token==='string'?req.query.token:'';if(!token||token.length<20)throw Object.assign(new Error('This verification link is invalid or expired.'),{status:400});const rows=await query<{id:string;user_id:string}>`UPDATE auth_tokens SET consumed_at=now() WHERE token_hash=${sha256(token)} AND token_type='email_verification' AND consumed_at IS NULL AND expires_at>now() RETURNING id,user_id`;if(!rows.length)throw Object.assign(new Error('This verification link is invalid or expired.'),{status:400});await query`UPDATE users SET email_verified_at=now(),updated_at=now() WHERE id=${rows[0].user_id}`;await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${rows[0].user_id},'account.email_verified','user',${rows[0].user_id},'{}'::jsonb)`;res.json({verified:true,message:'Email verified. You can sign in.'});}));
router.post('/password-recovery',requireCsrf,authLimit,asyncRoute(async(req,res)=>{const parsed=z.object({email:z.string().trim().email().max(254)}).safeParse(req.body);if(!parsed.success)throw badRequest('Enter a valid email address.');const rows=await query<{id:string;email:string}>`SELECT id,email FROM users WHERE email=${parsed.data.email.toLowerCase()}`;if(rows[0]){const token=randomToken();await query`UPDATE auth_tokens SET consumed_at=now() WHERE user_id=${rows[0].id} AND token_type='password_reset' AND consumed_at IS NULL`;await query`INSERT INTO auth_tokens(user_id,token_hash,token_type,expires_at) VALUES(${rows[0].id},${sha256(token)},'password_reset',now()+(${tokenTtlMinutes}||' minutes')::interval)`;const mail=emailTemplate('recovery','Reset your ProofPath password',`Reset your ProofPath password: ${appUrl}/reset-password?token=${token}`);const delivery=await sendTransactionalEmail({to:rows[0].email,...mail});await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${rows[0].id},'account.password_reset_requested','user',${rows[0].id},${JSON.stringify({emailDelivery:delivery.provider,emailDeliveryStatus:delivery.status})}::jsonb)`;}res.status(202).json({message:publicAuthMessage});}));
router.post('/password-reset',requireCsrf,authLimit,asyncRoute(async(req,res)=>{const parsed=z.object({token:z.string().min(20).max(200),newPassword:z.string().min(8).max(128)}).safeParse(req.body);if(!parsed.success)throw badRequest('Provide a valid reset token and new password.');const rows=await query<{id:string;user_id:string;email:string}>`UPDATE auth_tokens t SET consumed_at=now() FROM users u WHERE t.user_id=u.id AND t.token_hash=${sha256(parsed.data.token)} AND t.token_type='password_reset' AND t.consumed_at IS NULL AND t.expires_at>now() RETURNING t.id,t.user_id,u.email`;if(!rows.length)throw Object.assign(new Error('This reset link is invalid or expired.'),{status:400});const hash=await hashPassword(parsed.data.newPassword);await query`UPDATE users SET password_hash=${hash},updated_at=now() WHERE id=${rows[0].user_id}`;await query`DELETE FROM sessions WHERE user_id=${rows[0].user_id}`;const mail=emailTemplate('password_changed','Your password was changed','Your ProofPath password was reset successfully. All active sessions were signed out.');const delivery=await sendTransactionalEmail({to:rows[0].email,...mail});await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${rows[0].user_id},'account.password_reset_completed','user',${rows[0].user_id},${JSON.stringify({emailDelivery:delivery.provider,emailDeliveryStatus:delivery.status})}::jsonb)`;res.json({ok:true,message:'Password reset. Sign in with your new password.'});}));
router.post('/change-password',requireAuth,requireCsrf,asyncRoute(async(req,res)=>{const parsed=z.object({currentPassword:z.string().min(8),newPassword:z.string().min(8).max(128)}).safeParse(req.body);if(!parsed.success)throw badRequest('Enter a valid current and new password.');const rows=await query<{password_hash:string;email:string}>`SELECT password_hash,email FROM users WHERE id=${req.user!.id}`;if(!(await verifyPassword(parsed.data.currentPassword,rows[0].password_hash)))throw Object.assign(new Error('Current password is incorrect.'),{status:401});const hash=await hashPassword(parsed.data.newPassword);await query`UPDATE users SET password_hash=${hash},updated_at=now() WHERE id=${req.user!.id}`;await query`DELETE FROM sessions WHERE user_id=${req.user!.id}`;const mail=emailTemplate('password_changed','Your password was changed','Your ProofPath password was changed successfully. All active sessions were signed out.');const delivery=await sendTransactionalEmail({to:rows[0].email,...mail});await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${req.user!.id},'account.password_changed','user',${req.user!.id},${JSON.stringify({emailDelivery:delivery.provider,emailDeliveryStatus:delivery.status})}::jsonb)`;clearSessionCookies(res);res.json({ok:true});}));
export default router;
