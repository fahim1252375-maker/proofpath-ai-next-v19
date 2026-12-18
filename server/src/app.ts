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
import personalOpportunitiesRouter from './modules/personal-opportunities/routes.js';
import tasksRouter from './modules/tasks/routes.js';
import studentCommandCenterRouter from './modules/student-command-center/routes.js';
import notificationsRouter from './modules/notifications/routes.js';
import copilotRouter, { adminCopilotRouter } from './modules/copilot/routes.js';
import groundedCopilotRouter from './modules/copilot/grounded-routes.js';
import catalogueMcpRouter from './modules/mcp/catalogue-router.js';
import compareRouter from './modules/compare/routes.js';
import contactRouter, { adminContactRouter } from './modules/contact/routes.js';
import educationRouter, { adminEducationRouter } from './modules/education/routes.js';
import scholarshipsRouter, { adminScholarshipRouter } from './modules/scholarships/routes.js';
import testPlansRouter from './modules/test-plans/routes.js';
import budgetsRouter from './modules/budgets/routes.js';
import researchRouter from './modules/research/routes.js';
import pathfinderRouter from './modules/pathfinder/routes.js';
import studyPathwaysRouter from './modules/study-pathways/routes.js';
import calendarIntegrationRouter from './modules/integrations/calendar-routes.js';
import adminRequirementsRouter from './modules/admin-requirements/routes.js';
import catalogueOperationsRouter from './modules/catalogue-operations/routes.js';
import catalogueRecordRouter from './modules/catalogue-operations/record-routes.js';
import catalogueReviewRouter from './modules/catalogue-review/routes.js';
import cvStudioRouter from './modules/cv-studio/routes.js';
import currenciesRouter from './modules/currencies/routes.js';
import intelligenceRouter, { adminIntelligenceRouter } from './modules/intelligence/routes.js';
import documentsRouter from './modules/documents/routes.js';
import writingRouter from './modules/writing/routes.js';
import readinessRouter from './modules/readiness/routes.js';
import catalogueGatesRouter from './modules/catalogue-gates/routes.js';
import completionRouter from './modules/completion/routes.js';
import researchReviewRouter from './modules/research-review/routes.js';
import { studentResearchPreviewRouter } from './modules/research-review/student-preview.js';
import { emailProviderState } from './modules/auth/email.js';
import { getAiProviderRuntimeStatus, getAiProviderStatus } from './modules/copilot/provider.js';
import { universityDiscoveryEnabled } from './modules/discovery/university-search.js';
import promptLibraryRouter from './modules/prompts/routes.js';
import dataLifecycleRouter, { adminDataLifecycleRouter } from './modules/data-lifecycle/routes.js';
import { responseCompression } from './http/compression.js';
import commercialRouter, { adminCommercialRouter } from './modules/commercial/routes.js';
import universityDiscoveryRouter from './modules/discovery/routes.js';
import workspacesRouter from './modules/workspaces/routes.js';
import agencyWorkspaceCrmRouter from './modules/workspaces/agency-crm-routes.js';
import institutionWorkspaceOperationsRouter, { adminInstitutionVerificationRouter } from './modules/workspaces/institution-routes.js';
import { adminCatalogueCorrectionRouter, catalogueCorrectionRouter } from './modules/catalogue-corrections/routes.js';
import studentJourneyRouter from './modules/student-journey/routes.js';
import visaGuidanceRouter, { adminVisaGuidanceRouter } from './modules/student-journey/visa-guidance-routes.js';
import { sslCommerzSandboxState } from './modules/commercial/sslcommerz-sandbox.js';
import paymentRouter from './modules/commercial/payment-routes.js';
import dataRetentionRouter from './modules/data-lifecycle/retention-routes.js';
import documentScanAdminRouter from './modules/documents/scan-admin-routes.js';
import adminPaymentRouter from './modules/commercial/admin-payment-routes.js';
import adminUsersRouter from './modules/admin-users/routes.js';
import sourceListedDiscoveryRouter, { adminSourceListedDiscoveryRouter } from './modules/source-listed-discovery/routes.js';

export function createApp(){
 const app=express();
 app.disable('x-powered-by');
 const proxyHops=Number(process.env.TRUST_PROXY_HOPS??0);
 if(!Number.isInteger(proxyHops)||proxyHops<0||proxyHops>5)throw new Error('TRUST_PROXY_HOPS must be an integer from 0 to 5');
 app.set('trust proxy',proxyHops);
 // Helmet's upgrade-insecure-requests directive is appropriate behind an HTTPS
 // reverse proxy, but it upgrades local HTTP asset requests to https://127.0.0.1
 // in WebKit and breaks loopback validation. Enable it only when the configured
 // public application origin is explicitly HTTPS; HTTPS staging remains strict,
 // while local production previews stay testable without weakening other headers.
 const publicAppUrl=process.env.PUBLIC_APP_URL??'';
 const publicHttps=publicAppUrl.startsWith('https://');
 app.use(helmet({crossOriginResourcePolicy:{policy:'same-site'},contentSecurityPolicy:{useDefaults:true,directives:{upgradeInsecureRequests:publicHttps?[]:null}}}));
 app.use(responseCompression);
 const allowedOrigins=new Set((process.env.CORS_ORIGINS??'').split(',').map(x=>x.trim()).filter(Boolean));
 for(const origin of allowedOrigins){try{if(new URL(origin).origin!==origin)throw new Error();}catch{throw new Error(`Invalid CORS origin: ${origin}`);}}
 app.use((req,res,next)=>{
  const origin=req.get('origin');
  if(origin)res.vary('Origin');
  if(origin&&allowedOrigins.has(origin)){
   res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Access-Control-Allow-Credentials','true');res.vary('Origin');
   if(req.method==='OPTIONS'){res.setHeader('Access-Control-Allow-Methods','GET,POST,PUT,PATCH,DELETE,OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type,X-CSRF-Token,MCP-Protocol-Version,Mcp-Method,Mcp-Name');return res.status(204).end();}
  }
  next();
 });
 // Document uploads carry base64 overhead on top of the 5 MB binary limit.
 // Keep the larger parser scoped to this route family; other JSON APIs remain 2 MB.
 app.use('/api/documents',express.json({limit:'7mb'}));
 app.use(express.json({limit:'2mb'}));app.use(cookieParser());
 app.use('/api',optionalAuth);
 app.get('/api/health',asyncRoute(async(_req,res)=>{await db.execute(sql`SELECT 1`);res.json({status:'ok',database:'connected'});}));
 app.get('/api/health/readiness',asyncRoute(async(_req,res)=>{let database:'connected'|'unavailable'='connected';try{await db.execute(sql`SELECT 1`);}catch{database='unavailable';}const email=emailProviderState();const ai=await getAiProviderRuntimeStatus();res.status(database==='connected'?200:503).json({status:database==='connected'?'ready':'not_ready',database,email:{configured:email.configured,provider:email.provider,message:email.message,missing:email.missing??[]},ai:{state:ai.state,provider:ai.provider,model:ai.model,liveInvocation:ai.liveInvocation}});}));
 app.use('/api/docs/prompts', promptLibraryRouter);
 app.use('/api/data-lifecycle', dataLifecycleRouter);
 app.use('/api/auth',authRouter);
 app.use('/api/profiles',profilesRouter);
 app.use('/api/account',accountsRouter);
 app.use('/api/opportunities',opportunitiesRouter);
 app.use('/api/applications',applicationsRouter);
 app.use('/api/personal-opportunities',personalOpportunitiesRouter);
 app.use('/api/tasks',tasksRouter);
 app.use('/api/student-command-center',studentCommandCenterRouter);
 app.use('/api/notifications',notificationsRouter);
app.use('/api/copilot',groundedCopilotRouter);
app.use('/api/copilot',copilotRouter);
app.use('/api/mcp',catalogueMcpRouter);
 app.use('/api/compare',compareRouter);
 app.use('/api/currencies',currenciesRouter);
 app.use('/api/intelligence',intelligenceRouter);
 app.use('/api/discovery',universityDiscoveryRouter);
 app.use('/api/source-listed-discovery',sourceListedDiscoveryRouter);
 app.use('/api/contact',contactRouter);
 app.use('/api/commercial',commercialRouter);
 app.use('/api/commercial/checkout',paymentRouter);
 app.use('/api/workspaces',workspacesRouter);
 app.use('/api/workspaces',agencyWorkspaceCrmRouter);
 app.use('/api/workspaces',institutionWorkspaceOperationsRouter);
 app.use('/api/education',educationRouter);
 app.use('/api/catalogue/corrections',catalogueCorrectionRouter);
 app.use('/api/scholarships',scholarshipsRouter);
 app.use('/api/test-plans',testPlansRouter);
 app.use('/api/budgets',budgetsRouter);
 app.use('/api/research',researchRouter);
 app.use('/api/pathfinder',pathfinderRouter);
 app.use('/api/study-pathways',studyPathwaysRouter);
 app.use('/api/integrations/calendar',calendarIntegrationRouter);
app.use('/api/student-journey',studentJourneyRouter);
app.use('/api/student-journey/visa-guidance',visaGuidanceRouter);
 app.use('/api/cvs',cvStudioRouter);
 app.use('/api/documents',documentsRouter);
 app.use('/api/writing',writingRouter);
 app.use('/api/readiness',readinessRouter);
 app.use('/api/admin/requirements',adminRequirementsRouter);
 app.use('/api/admin/catalogue',catalogueOperationsRouter);
 app.use('/api/admin/catalogue/records',catalogueRecordRouter);
 app.use('/api/admin/catalogue-review',catalogueReviewRouter);
 app.use('/api/admin/data-lifecycle',adminDataLifecycleRouter);
 app.use('/api/admin/data-retention',dataRetentionRouter);
 app.use('/api/admin/document-scans',documentScanAdminRouter);
 app.use('/api/admin/catalogue-gates',catalogueGatesRouter);
 app.use('/api/admin/completion',completionRouter);
 app.use('/api/admin/research-review',researchReviewRouter);
 app.use('/api/research-review/preview',studentResearchPreviewRouter);
 const admin=express.Router();
 admin.use(requireAdmin);
 admin.get('/audit',asyncRoute(async(req,res)=>{
  const limit=Math.max(1,Math.min(100,Number(req.query.limit)||50));
  const rows=await db.execute(sql`SELECT id,actor_id,action,target_type,target_id,metadata,created_at FROM audit_events ORDER BY created_at DESC LIMIT ${limit}`);
  res.setHeader('Cache-Control','private, no-store');
  res.json({events:rows.rows});
 }));
 admin.get('/integrations/readiness',asyncRoute(async(_req,res)=>{
  const email=emailProviderState();
  const ai=getAiProviderStatus();
  const discoveryEnabled=universityDiscoveryEnabled();
  const paymentSandbox=sslCommerzSandboxState();
  res.json({
   generatedAt:new Date().toISOString(),
   email:{configurationReady:email.configured,provider:email.provider,missing:email.missing??[],verification:'configuration_only; no delivery attempted'},
   ai:{state:ai.state,provider:ai.provider,model:ai.model,configuredForInvocation:ai.liveInvocation,verification:'configuration_only; no provider request made'},
   universityDiscovery:{enabled:discoveryEnabled,providerConfigured:discoveryEnabled,verification:'configuration_only; no search request made'},
   payments:{checkoutEnabled:false,checkoutLifecycleImplemented:true,sandbox:{provider:paymentSandbox.provider,configured:paymentSandbox.configured,enabled:paymentSandbox.enabled,missing:paymentSandbox.missing,environment:paymentSandbox.environment},verification:'not_performed',reason:'Sandbox checkout lifecycle is implemented but currently unavailable because plans are unpriced and sandbox credentials/end-to-end provider validation are not verified. Live checkout remains disabled.'},
  });
 admin.post('/integrations/email/preflight',requireCsrf,asyncRoute(async(_req,res)=>{
  const email=emailProviderState();
  const sender=(process.env.EMAIL_FROM??'').trim();
  const senderAddress=sender.match(/<([^>]+)>/)?.[1]?.trim()??sender;
  const senderSyntaxValid=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderAddress);
  const configured=email.configured&&senderSyntaxValid;
  res.status(configured?200:503).json({provider:email.provider,configurationReady:configured,senderSyntaxValid,missing:[...(email.missing??[]),...(!senderSyntaxValid?['EMAIL_FROM sender syntax']:[])],verifiedSender:false,liveDeliveryVerified:false,deliveryAttempted:false,message:configured?'Configuration shape is valid. Sender ownership and mailbox delivery still require provider confirmation; this preflight sent no email.':'Email configuration is incomplete. No email was sent.'});
 }));
 }));
 admin.use('/opportunities',adminOpportunityRouter);
 admin.use('/users',adminUsersRouter);
 admin.use('/source-listed-discovery',adminSourceListedDiscoveryRouter);
 admin.use('/catalogue-corrections',adminCatalogueCorrectionRouter);
 admin.use('/contact-messages',adminContactRouter);
 admin.use('/commercial',adminCommercialRouter);
 admin.use('/billing',adminPaymentRouter);
 admin.use('/education',adminEducationRouter);
 admin.use('/institution-verifications',adminInstitutionVerificationRouter);
 admin.use('/visa-guidance',adminVisaGuidanceRouter);
 admin.use('/scholarships',adminScholarshipRouter);
 admin.use('/copilot',adminCopilotRouter);
 admin.use('/intelligence',adminIntelligenceRouter);
 app.use('/api/admin',admin);
 const staticRoot=join(process.cwd(),'dist');
 if(existsSync(join(staticRoot,'index.html'))){app.use(express.static(staticRoot,{index:false,setHeaders:(res,filePath)=>{if(/(?:-|\.)[A-Za-z0-9_-]{8,}\.(?:js|css|map|png|jpg|jpeg|webp|avif|svg|woff2?)$/i.test(filePath)){res.setHeader('Cache-Control','public, max-age=31536000, immutable');}else{res.setHeader('Cache-Control','no-cache');}}}));app.use((req,res,next)=>{if(req.method==='GET'&&!req.path.startsWith('/api')){res.setHeader('Cache-Control','no-cache');return res.sendFile('index.html',{root:staticRoot});}next();});}
 app.use((_req,res)=>res.status(404).json({error:{code:'NOT_FOUND',message:'Resource not found.'}}));
 app.use((err:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{const e=err as {status?:number;message?:string;code?:string};const status=e.status&&e.status>=400&&e.status<600?e.status:500;const message=status===500?'An unexpected server error occurred.':(e.message??'Request failed.');if(status===500)console.error(err);res.status(status).json({error:{code:status===500?'INTERNAL_ERROR':e.code??'REQUEST_ERROR',message}});});
 return app;
}
