import 'dotenv/config';
import express from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { optionalAuth, requireAdmin, requireCsrf } from './auth.js';
import { asyncRoute } from './lib.js';
import authRouter from './modules/auth/routes.js';
import profilesRouter from './modules/profiles/routes.js';
import accountsRouter from './modules/accounts/routes.js';
import opportunitiesRouter, { adminOpportunityRouter } from './modules/opportunities/routes.js';
import applicationsRouter from './modules/applications/routes.js';
import tasksRouter from './modules/tasks/routes.js';
import notificationsRouter from './modules/notifications/routes.js';
import copilotRouter from './modules/copilot/routes.js';
import compareRouter from './modules/compare/routes.js';
import contactRouter, { adminContactRouter } from './modules/contact/routes.js';
import educationRouter, { adminEducationRouter } from './modules/education/routes.js';
import scholarshipsRouter, { adminScholarshipRouter } from './modules/scholarships/routes.js';
import testPlansRouter from './modules/test-plans/routes.js';
import budgetsRouter from './modules/budgets/routes.js';
import researchRouter from './modules/research/routes.js';
import pathfinderRouter from './modules/pathfinder/routes.js';
import adminRequirementsRouter from './modules/admin-requirements/routes.js';
import catalogueOperationsRouter from './modules/catalogue-operations/routes.js';
import catalogueRecordRouter from './modules/catalogue-operations/record-routes.js';
import cvStudioRouter from './modules/cv-studio/routes.js';

export function createApp(){
 const app=express();
 app.disable('x-powered-by');
 const proxyHops=Number(process.env.TRUST_PROXY_HOPS??0);
 if(!Number.isInteger(proxyHops)||proxyHops<0||proxyHops>5)throw new Error('TRUST_PROXY_HOPS must be an integer from 0 to 5');
 app.set('trust proxy',proxyHops);
 app.use(helmet({crossOriginResourcePolicy:{policy:'same-site'}}));
 const allowedOrigins=new Set((process.env.CORS_ORIGINS??'').split(',').map(x=>x.trim()).filter(Boolean));
 for(const origin of allowedOrigins){try{if(new URL(origin).origin!==origin)throw new Error();}catch{throw new Error(`Invalid CORS origin: ${origin}`);}}
 app.use((req,res,next)=>{
  const origin=req.get('origin');
  if(origin)res.vary('Origin');
  if(origin&&allowedOrigins.has(origin)){
   res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Access-Control-Allow-Credentials','true');res.vary('Origin');
   if(req.method==='OPTIONS'){res.setHeader('Access-Control-Allow-Methods','GET,POST,PUT,PATCH,DELETE,OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type,X-CSRF-Token');return res.status(204).end();}
  }
  next();
 });
 app.use(express.json({limit:'100kb'}));app.use(cookieParser());
 app.use('/api',optionalAuth);
 app.get('/api/health',asyncRoute(async(_req,res)=>{await db.execute(sql`SELECT 1`);res.json({status:'ok',database:'connected'});}));
 app.use('/api/auth',authRouter);
 app.use('/api/profiles',profilesRouter);
 app.use('/api/account',accountsRouter);
 app.use('/api/opportunities',opportunitiesRouter);
 app.use('/api/applications',applicationsRouter);
 app.use('/api/tasks',tasksRouter);
 app.use('/api/notifications',notificationsRouter);
 app.use('/api/copilot',copilotRouter);
 app.use('/api/compare',compareRouter);
 app.use('/api/contact',contactRouter);
 app.use('/api/education',educationRouter);
 app.use('/api/scholarships',scholarshipsRouter);
 app.use('/api/test-plans',testPlansRouter);
 app.use('/api/budgets',budgetsRouter);
 app.use('/api/research',researchRouter);
 app.use('/api/pathfinder',pathfinderRouter);
 app.use('/api/cvs',cvStudioRouter);
 app.use('/api/admin/requirements',adminRequirementsRouter);
 app.use('/api/admin/catalogue',catalogueOperationsRouter);
 app.use('/api/admin/catalogue/records',catalogueRecordRouter);
 const admin=express.Router();admin.use(requireAdmin);admin.get('/audit',asyncRoute(async(req,res)=>{const limit=Math.max(1,Math.min(100,Number(req.query.limit)||50));const rows=await db.execute(sql`SELECT id,actor_id,action,target_type,target_id,metadata,created_at FROM audit_events ORDER BY created_at DESC LIMIT ${limit}`);res.json({events:rows.rows});}));admin.use('/opportunities',requireCsrf,adminOpportunityRouter);admin.use('/contact-messages',adminContactRouter);admin.use('/education',adminEducationRouter);admin.use('/scholarships',adminScholarshipRouter);app.use('/api/admin',admin);
 const staticRoot=join(process.cwd(),'dist');
 if(existsSync(join(staticRoot,'index.html'))){app.use(express.static(staticRoot,{index:false}));app.use((req,res,next)=>{if(req.method==='GET'&&!req.path.startsWith('/api'))return res.sendFile(join(staticRoot,'index.html'));next();});}
 app.use((_req,res)=>res.status(404).json({error:{code:'NOT_FOUND',message:'Resource not found.'}}));
 app.use((err:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{const e=err as {status?:number;message?:string;code?:string};const status=e.status&&e.status>=400&&e.status<600?e.status:500;const message=status===500?'An unexpected server error occurred.':(e.message??'Request failed.');if(status===500)console.error(err);res.status(status).json({error:{code:status===500?'INTERNAL_ERROR':e.code??'REQUEST_ERROR',message}});});
 return app;
}
