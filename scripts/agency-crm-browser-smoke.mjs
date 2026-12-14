import { randomBytes } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import AxeBuilder from '@axe-core/playwright';
import { chromium, request } from 'playwright';

const base=process.env.AGENCY_CRM_BASE??'http://127.0.0.1:4187';
const databaseUrl=process.env.DATABASE_URL;
const database=databaseUrl?new URL(databaseUrl):null;
const artifactDir=resolve(process.env.AGENCY_CRM_ARTIFACT_DIR??'artifacts/v34/browser-agency-crm-20261213-a');
if(!database||!['127.0.0.1','localhost','::1'].includes(database.hostname)||!database.pathname.includes('proofpath_test_agency_crm'))throw new Error('Agency CRM browser QA requires a loopback-only disposable database.');
const origin=new URL(base);
if(origin.protocol!=='http:'||origin.hostname!=='127.0.0.1'||!origin.port)throw new Error('Agency CRM browser QA may only use a local loopback HTTP app.');
try{await access(artifactDir);throw new Error(`Refusing to overwrite existing evidence at ${artifactDir}.`);}catch(error){if(error instanceof Error&&error.message.startsWith('Refusing'))throw error;}
await mkdir(artifactDir,{recursive:true});

const pool=new Pool({connectionString:databaseUrl,max:2});
const browser=await chromium.launch({headless:true});
const suffix=`${Date.now()}-${randomBytes(4).toString('hex')}`;
const summary={schema:'proofpath.agency-crm-browser-smoke.v1',syntheticOnly:true,localOnly:true,status:'FAIL',checks:[],viewports:[]};
let owner,counsellor,workspaceId='',leadId='';

async function createAccount(label){
 const api=await request.newContext({baseURL:base});
 let result=await api.get('/api/auth/csrf');if(!result.ok())throw new Error(`CSRF initialization failed (${result.status()}).`);
 let csrfToken=(await result.json()).csrfToken;
 result=await api.post('/api/auth/register',{headers:{'x-csrf-token':csrfToken},data:{email:`agency-crm-${label}-${suffix}@proofpath.invalid`,password:`Local-CRM-QA-${randomBytes(18).toString('base64url')}-84!`,termsAccepted:true}});
 if(result.status()!==201)throw new Error(`Synthetic ${label} registration failed (${result.status()}).`);
 const account=await result.json();
 result=await api.get('/api/auth/me');if(!result.ok()||(await result.json()).user.role!=='student')throw new Error(`Synthetic ${label} must authenticate as a Student account.`);
 result=await api.get('/api/auth/csrf');if(!result.ok())throw new Error(`Authenticated ${label} CSRF initialization failed.`);
 csrfToken=(await result.json()).csrfToken;
 return {id:String(account.user.id),email:`agency-crm-${label}-${suffix}@proofpath.invalid`,csrfToken,api,storageState:await api.storageState()};
}
async function refreshCsrf(account){const response=await account.api.get('/api/auth/csrf');if(!response.ok())throw new Error('Could not refresh authenticated CSRF token.');account.csrfToken=(await response.json()).csrfToken;}

try{
 const state=await pool.query('SELECT current_database() AS name,count(*)::int AS migrations FROM schema_migrations');
 if(state.rows[0].name!==database.pathname.slice(1)||state.rows[0].migrations<47)throw new Error('Expected the isolated agency CRM database migrated through 0047.');
 [owner,counsellor]=await Promise.all([createAccount('owner'),createAccount('counsellor')]);
 let response=await owner.api.post('/api/workspaces',{headers:{'x-csrf-token':owner.csrfToken},data:{name:`Synthetic Agency CRM ${suffix}`,type:'agency'}});
 if(response.status()!==201)throw new Error(`Agency workspace creation failed (${response.status()}).`);
 workspaceId=String((await response.json()).workspace.id);
 await refreshCsrf(owner);
 response=await owner.api.post(`/api/workspaces/${workspaceId}/invitations`,{headers:{'x-csrf-token':owner.csrfToken},data:{email:counsellor.email,role:'counsellor'}});
 if(response.status()!==201)throw new Error(`Counsellor invitation failed (${response.status()}).`);
 const invitePayload=await response.json();
 const invitation=invitePayload.invitation;
 await refreshCsrf(counsellor);
 response=await counsellor.api.post(`/api/workspaces/${workspaceId}/invitations/${invitation.id}/accept`,{headers:{'x-csrf-token':counsellor.csrfToken},data:{token:invitePayload.inviteToken}});
 if(response.status()!==200)throw new Error(`Counsellor could not accept the invitation (${response.status()}).`);
 const counsellorId=counsellor.id;

 const pageContext=await browser.newContext({storageState:owner.storageState,viewport:{width:390,height:900}});
 const page=await pageContext.newPage();
 const runtimeErrors=[];page.on('pageerror',error=>runtimeErrors.push(error.message));
 await page.goto(`${base}/app/workspaces`,{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:/Shared planning, with choice/}).waitFor({state:'visible',timeout:10000});
 await page.getByRole('heading',{name:/Lead pipeline & follow-ups/}).waitFor({state:'visible',timeout:10000});
 const visibleWorkspaces=await owner.api.get('/api/workspaces');
 const visibleWorkspace=(await visibleWorkspaces.json()).workspaces.find(row=>row.id===workspaceId);
 if(visibleWorkspace?.membership_role!=='owner')throw new Error(`Browser account did not load as workspace owner: ${JSON.stringify(visibleWorkspace)}`);
 await page.getByRole('button',{name:/List/}).click();
 const contactName=`Synthetic agency lead ${suffix}`;
 await page.getByLabel('Contact name').fill(contactName);
 await page.getByLabel('Contact email · optional').fill(`prospect-${suffix}@example.invalid`);
 await page.getByLabel('Lead source').selectOption('referral');
 await page.getByLabel('Contact preference · agency recorded').selectOption('requested_contact');
 await page.getByLabel('Study country · optional').fill('GB');
 await page.getByLabel('Study area · optional').fill('Engineering');
 const assignmentSelect=page.locator('.agency-crm-create .agency-crm-form select').nth(2);
 await assignmentSelect.waitFor({state:'visible',timeout:5000}).catch(async()=>{throw new Error(`Owner assignment control was missing. Workspace role=${visibleWorkspace.membership_role}; form=${await page.locator('.agency-crm-create .agency-crm-form').innerText().catch(()=>'(form missing)')}`)});
 await assignmentSelect.selectOption(counsellorId);
 await page.getByRole('button',{name:'Save lead'}).click();
 const leadCard=page.locator('.agency-crm-lead').filter({hasText:contactName});
 await leadCard.waitFor({state:'visible',timeout:10000}).catch(async()=>{
  const leadResponse=await owner.api.get(`/api/workspaces/${workspaceId}/agency/crm/leads`);
  const debug={apiStatus:leadResponse.status(),apiLeads:(await leadResponse.json()).leads?.map(row=>({id:row.id,contact_name:row.contact_name,assigned_counsellor_id:row.assigned_counsellor_id})),alerts:await page.locator('[role="alert"]').allInnerTexts(),notices:await page.locator('[role="status"]').allInnerTexts(),form:await page.locator('.agency-crm-create .agency-crm-form').innerText().catch(()=>'(form missing)'),leads:await page.locator('.agency-crm-lead').allInnerTexts(),networkErrors:runtimeErrors};
  await page.screenshot({path:resolve(artifactDir,'agency-crm-create-failure.png'),fullPage:true});
  throw new Error(`Created lead did not appear in the owner pipeline: ${JSON.stringify(debug)}`);
 });
 const createdLeads=await owner.api.get(`/api/workspaces/${workspaceId}/agency/crm/leads`);
 const leadRows=(await createdLeads.json()).leads;
 const lead=leadRows.find(row=>row.contact_name===contactName);
 if(!lead||lead.assigned_counsellor_id!==counsellorId||lead.contact_email!==`prospect-${suffix}@example.invalid`)throw new Error('Agency lead was not persisted with the selected workspace counsellor.');
 leadId=String(lead.id);

 const stagePatch=page.waitForResponse(response=>response.request().method()==='PATCH'&&response.url().includes(`/agency/crm/leads/${leadId}`),{timeout:10000});
 await leadCard.getByLabel('Pipeline stage').selectOption('qualified');
 const stageResponse=await stagePatch;
 if(stageResponse.status()!==200)throw new Error(`Pipeline stage request failed (${stageResponse.status()}): ${await stageResponse.text()}`);
 const savedStage=await owner.api.get(`/api/workspaces/${workspaceId}/agency/crm/leads`);
 const savedStageLead=(await savedStage.json()).leads.find(row=>row.id===leadId);
 if(savedStageLead?.stage!=='qualified')throw new Error(`Pipeline stage did not persist: ${JSON.stringify({stage:savedStageLead?.stage,alerts:await page.locator('[role="alert"]').allInnerTexts()})}`);
 await page.waitForFunction(id=>document.querySelector(`[data-lead-id="${id}"] .agency-crm-controls select`)?.value==='qualified',leadId,{timeout:10000});
 const activityDetails=leadCard.locator('details.agency-crm-activity');
 await activityDetails.locator('summary').click();
 if(!await activityDetails.evaluate(element=>element.open))throw new Error('Lead activity disclosure did not open after its summary was clicked.');
 await activityDetails.locator('textarea').waitFor({state:'visible',timeout:5000});
 await leadCard.getByLabel('Add private note').fill('Synthetic browser QA note.');
 await leadCard.getByRole('button',{name:'Save note'}).click();
 await page.waitForLoadState('networkidle');
 const dueDate=new Date(Date.now()+86_400_000).toISOString().slice(0,10);
 await leadCard.getByLabel('Follow-up task').fill('Confirm study goals during the next requested conversation');
 await leadCard.getByLabel('Due date').fill(dueDate);
 const taskPost=page.waitForResponse(response=>response.request().method()==='POST'&&response.url().includes(`/agency/crm/leads/${leadId}/tasks`),{timeout:10000});
 await leadCard.locator('.agency-crm-task-form').getByRole('button',{name:'Add follow-up'}).click();
 const taskResponse=await taskPost;
 if(taskResponse.status()!==201)throw new Error(`Follow-up request failed (${taskResponse.status()}): ${await taskResponse.text()}`);
 await page.waitForLoadState('networkidle');
 const taskRow=leadCard.locator('.agency-crm-task').filter({hasText:'Confirm study goals during the next requested conversation'});
 await taskRow.waitFor({state:'visible',timeout:10000});
 const persisted=await owner.api.get(`/api/workspaces/${workspaceId}/agency/crm/leads`);
 const persistedLead=(await persisted.json()).leads.find(row=>row.id===leadId);
 if(persistedLead?.stage!=='qualified'||!persistedLead.activities.some(row=>row.content==='Synthetic browser QA note.')||!persistedLead.follow_up_tasks.some(row=>row.title==='Confirm study goals during the next requested conversation'))throw new Error('Pipeline stage, activity note, or follow-up did not persist.');
 const report=await owner.api.get(`/api/workspaces/${workspaceId}/agency/crm/report`);
 if(!report.ok()||(await report.json()).metrics.total_leads!==1)throw new Error('Agency CRM metrics did not reflect the synthetic lead.');
 const downloadPromise=page.waitForEvent('download');await page.getByRole('link',{name:'Export summary'}).click();const download=await downloadPromise;
 if(download.suggestedFilename()!=='agency-crm-summary.csv')throw new Error('CRM report export filename did not match.');
 const csvPath=resolve(artifactDir,download.suggestedFilename());await download.saveAs(csvPath);
 const csv=await readFile(csvPath,'utf8');if(!csv.includes('total_leads,1')||csv.includes(contactName)||csv.includes(`prospect-${suffix}`))throw new Error('CRM CSV must include aggregates and exclude lead personal data.');

 await page.setViewportSize({width:390,height:900});
 const accessibility=await new AxeBuilder({page}).include('.agency-crm').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
 if(accessibility.violations.length)throw new Error(`Agency CRM accessibility violations: ${JSON.stringify(accessibility.violations.map(item=>({id:item.id,impact:item.impact,nodes:item.nodes.map(node=>({target:node.target,summary:node.failureSummary}))})))}`);
 for(const width of [360,390,768,1024,1280,1440]){await page.setViewportSize({width,height:900});const measurement=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth}));summary.viewports.push({...measurement,noHorizontalOverflow:measurement.scrollWidth<=measurement.width});}
 if(summary.viewports.some(viewport=>!viewport.noHorizontalOverflow))throw new Error(`Agency CRM layout overflowed a tested width: ${JSON.stringify(summary.viewports)}`);
 await page.setViewportSize({width:390,height:900});await page.screenshot({path:resolve(artifactDir,'agency-crm-390.png'),fullPage:true});
 await page.setViewportSize({width:1280,height:900});await page.screenshot({path:resolve(artifactDir,'agency-crm-1280.png'),fullPage:true});

 const counsellorPageContext=await browser.newContext({storageState:counsellor.storageState,viewport:{width:390,height:900}});
 const counsellorPage=await counsellorPageContext.newPage();counsellorPage.on('pageerror',error=>runtimeErrors.push(error.message));
 await counsellorPage.goto(`${base}/app/workspaces`,{waitUntil:'domcontentloaded'});
 await counsellorPage.getByRole('heading',{name:/Lead pipeline & follow-ups/}).waitFor({state:'visible',timeout:10000});
 await counsellorPage.getByRole('button',{name:/List/}).click();
 await counsellorPage.locator('.agency-crm-lead').filter({hasText:contactName}).waitFor({state:'visible',timeout:10000});
 const deniedReport=await counsellor.api.get(`/api/workspaces/${workspaceId}/agency/crm/report.csv`);
 if(deniedReport.status()!==403)throw new Error(`Counsellor unexpectedly accessed manager CSV report (HTTP ${deniedReport.status()}).`);
 const counselorLeads=await counsellor.api.get(`/api/workspaces/${workspaceId}/agency/crm/leads`);
 if((await counselorLeads.json()).leads.some(row=>row.assigned_counsellor_id!==counsellorId))throw new Error('Counsellor view included an unassigned lead.');
 if(runtimeErrors.length)throw new Error(`Browser runtime errors: ${JSON.stringify(runtimeErrors)}`);

 summary.checks.push({name:'owner records and persists a workspace-scoped lead with a counsellor assignment',pass:true});
 summary.checks.push({name:'pipeline stage, private activity and dated follow-up persist',pass:true});
 summary.checks.push({name:'workspace aggregate report exports without lead personal data',pass:true});
 summary.checks.push({name:'counsellor sees only assigned leads and cannot access manager report CSV',pass:true});
 summary.checks.push({name:'agency CRM tagged Axe accessibility scan',violations:accessibility.violations.length,pass:true});
 summary.checks.push({name:'responsive agency CRM at six widths',viewports:summary.viewports,pass:true});
 summary.checks.push({name:'no browser runtime errors',errors:runtimeErrors.length,pass:true});
 summary.status='PASS';
 await Promise.all([pageContext.close(),counsellorPageContext.close()]);
}finally{
 await browser.close();
 await Promise.all([owner?.api?.dispose(),counsellor?.api?.dispose()].filter(Boolean));
 if(workspaceId)await pool.query('DELETE FROM customer_workspaces WHERE id=$1',[workspaceId]);
 const userIds=[owner?.id,counsellor?.id].filter(Boolean);
 if(userIds.length)await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])',[userIds]);
 const residual=await pool.query(`SELECT (SELECT count(*)::int FROM users WHERE id=ANY($1::uuid[])) AS users,
   (SELECT count(*)::int FROM workspace_agency_leads WHERE id=$2) AS leads,
   (SELECT count(*)::int FROM workspace_agency_follow_up_tasks WHERE workspace_id=$3) AS tasks`,[userIds,leadId||null,workspaceId||null]);
 summary.cleanup={verified:true,...residual.rows[0]};
 if(Object.values(residual.rows[0]).some(value=>value!==0))throw new Error(`Synthetic CRM fixtures remain after cleanup: ${JSON.stringify(residual.rows[0])}`);
 await pool.end();
}
await writeFile(resolve(artifactDir,'agency-crm-browser-smoke.json'),`${JSON.stringify(summary,null,2)}\n`);
console.log(JSON.stringify({status:summary.status,checks:summary.checks.length,viewports:summary.viewports,cleanup:summary.cleanup,artifact:artifactDir},null,2));
if(summary.status!=='PASS')process.exitCode=1;
