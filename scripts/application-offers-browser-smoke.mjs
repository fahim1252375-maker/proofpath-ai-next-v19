import { randomBytes } from 'node:crypto';
import { mkdir, access, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import AxeBuilder from '@axe-core/playwright';
import { chromium, request } from 'playwright';

const base=process.env.APPLICATION_OFFERS_BASE??'http://127.0.0.1:4183';
const databaseUrl=process.env.DATABASE_URL;
const database=databaseUrl?new URL(databaseUrl):null;
const artifactDir=resolve(process.env.APPLICATION_OFFERS_ARTIFACT_DIR??'artifacts/v31/browser-application-offers-20261212');
if(!database||!['127.0.0.1','localhost','::1'].includes(database.hostname)||!database.pathname.includes('proofpath_test_application_browser'))throw new Error('Offer comparison browser QA requires a loopback-only application test database.');
const origin=new URL(base);
if(origin.protocol!=='http:'||origin.hostname!=='127.0.0.1'||!origin.port)throw new Error('Offer comparison browser QA may only use a local loopback HTTP app.');
try{await access(artifactDir);throw new Error(`Refusing to overwrite existing evidence at ${artifactDir}.`);}catch(error){if(error instanceof Error&&error.message.startsWith('Refusing'))throw error;}
await mkdir(artifactDir,{recursive:true});

const pool=new Pool({connectionString:databaseUrl,max:2});
const browser=await chromium.launch({headless:true});
const suffix=`${Date.now()}-${randomBytes(4).toString('hex')}`;
const summary={schema:'proofpath.application-offer-comparison-browser-smoke.v1',syntheticOnly:true,localOnly:true,status:'FAIL',checks:[]};
let student,other,opportunityId;

async function createStudent(label){
 const context=await request.newContext({baseURL:base});
 const csrf=await context.get('/api/auth/csrf');
 if(!csrf.ok())throw new Error(`CSRF initialization failed (${csrf.status()}).`);
 const {csrfToken}=await csrf.json();
 const created=await context.post('/api/auth/register',{headers:{'x-csrf-token':csrfToken},data:{email:`offer-${label}-${suffix}@proofpath.invalid`,password:`Local-QA-${randomBytes(18).toString('base64url')}-71!`,termsAccepted:true}});
 if(created.status()!==201)throw new Error(`Synthetic Student registration failed (${created.status()}).`);
 const me=await context.get('/api/auth/me');
 if(!me.ok()||(await me.json()).user.role!=='student')throw new Error('Browser session is not authenticated as a Student.');
 const renewedCsrf=await context.get('/api/auth/csrf');
 if(!renewedCsrf.ok())throw new Error(`Authenticated CSRF initialization failed (${renewedCsrf.status()}).`);
 return {id:String((await created.json()).user.id),csrfToken:(await renewedCsrf.json()).csrfToken,api:context,storageState:await context.storageState()};
}

try{
 const state=await pool.query('SELECT current_database() AS name,count(*)::int AS migrations FROM schema_migrations');
 if(state.rows[0].name!==database.pathname.slice(1)||state.rows[0].migrations<46)throw new Error('Expected isolated application browser database with all current migrations.');
 [student,other]=await Promise.all([createStudent('student'),createStudent('other')]);
 const opportunity=await pool.query("INSERT INTO opportunities(title,summary,category,country_code,status,verification_status,deadline) VALUES($1,'Synthetic local offer comparison fixture','Scholarship','GB','published','reviewed','2027-05-01') RETURNING id",[`Synthetic offer comparison ${suffix}`]);
 opportunityId=String(opportunity.rows[0].id);
 const created=await student.api.post('/api/applications',{headers:{'x-csrf-token':student.csrfToken},data:{opportunityId,programmeName:'Synthetic browser programme',countryCode:'GB'}});
 if(created.status()!==201)throw new Error(`Application plan creation failed (${created.status()}).`);
 const applicationId=String((await created.json()).application.id);
 const taskCreated=await student.api.post(`/api/applications/${applicationId}/tasks`,{headers:{'x-csrf-token':student.csrfToken},data:{title:'Synthetic evidence review task',dueAt:'2027-04-15T00:00:00.000Z'}});
 if(taskCreated.status()!==201)throw new Error(`Application summary task fixture failed (${taskCreated.status()}).`);
 const pageContext=await browser.newContext({storageState:student.storageState,viewport:{width:390,height:900}});
 const page=await pageContext.newPage();
 const runtimeErrors=[];page.on('pageerror',error=>runtimeErrors.push(error.message));
 const title=`Synthetic offer comparison ${suffix}`;
 await page.goto(`${base}/app/applications`,{waitUntil:'domcontentloaded'});
 const applicationCard=page.locator('.cv-grid > .card').filter({hasText:title});
 await applicationCard.waitFor({state:'visible',timeout:10000});
 const statusControl=applicationCard.getByLabel(`Status for ${title}`);
 for(const status of ['researching','preparing','ready_to_apply']){
  await statusControl.locator(`option[value="${status}"]`).waitFor({state:'attached',timeout:10000});
  await statusControl.selectOption(status);
  await page.waitForFunction(async({id,next})=>{const response=await fetch(`/api/applications/${id}`);if(!response.ok)return false;const result=await response.json();return result.application?.status===next},{id:applicationId,next:status},{timeout:10000});
 }
 const updatedApplication=await student.api.get(`/api/applications/${applicationId}`);
 const updatedApplicationBody=await updatedApplication.json();
 if(updatedApplicationBody.application?.status!=='ready_to_apply')throw new Error(`The application did not enter ready-to-apply status: ${JSON.stringify({status:updatedApplication.status(),body:updatedApplicationBody})}`);
 if(await statusControl.locator('option[value="submitted"]').count())throw new Error('Submitted was exposed as a direct status choice without evidence.');
 await applicationCard.getByRole('button',{name:'View detail'}).click();
 await page.locator('.application-detail-panel').waitFor({state:'visible',timeout:10000});
 await page.getByLabel('Confirmation or official source title').fill('Synthetic external submission confirmation');
 await page.getByLabel('HTTPS evidence reference').fill('https://university.example/submit/confirmation?token=synthetic-private#receipt');
 await page.getByLabel('Date submitted').fill(new Date().toISOString().slice(0,10));
 await page.getByRole('checkbox',{name:/I confirm that I submitted this through the external portal/}).check();
 await page.getByRole('button',{name:'Record external submission'}).click();
 await page.getByText('External submission recorded from your confirmation.',{exact:false}).waitFor({state:'visible',timeout:10000});
 const submittedDetail=await student.api.get(`/api/applications/${applicationId}`);const submittedBody=await submittedDetail.json();const submissionEvent=submittedBody.events.find(event=>event.event_type==='application.external_submission_recorded');
 if(submittedBody.application.status!=='submitted'||submissionEvent?.metadata?.evidence_source_url!=='https://university.example/submit/confirmation'||submissionEvent?.metadata?.independently_verified!==false)throw new Error('External submission status or private evidence metadata was not recorded safely.');
 for(const status of ['under_review','conditional_offer']){
  await statusControl.locator(`option[value="${status}"]`).waitFor({state:'attached',timeout:10000});
  await statusControl.selectOption(status);
  await page.waitForFunction(async({id,next})=>{const response=await fetch(`/api/applications/${id}`);if(!response.ok)return false;const result=await response.json();return result.application?.status===next},{id:applicationId,next:status},{timeout:10000});
 }
 const offerState=await student.api.get(`/api/applications/${applicationId}`);if((await offerState.json()).application?.status!=='conditional_offer')throw new Error('The application did not enter the offer status after submission review.');
 if(!(await page.getByRole('heading',{name:'Compare this offer'}).count()))throw new Error(`Application details omitted the offer form: ${(await applicationCard.innerText()).slice(0,600)}`);
 await page.getByLabel('Tuition amount').fill('15000');
 await page.getByLabel('Tuition currency (3-letter code)').fill('gbp');
 await page.getByLabel('Living cost amount').fill('12000');
 await page.getByLabel('Living cost currency (3-letter code)').fill('GBP');
 await page.getByLabel('Scholarship amount').fill('5000');
 await page.getByLabel('Scholarship currency (3-letter code)').fill('GBP');
 await page.getByLabel('Deposit amount').fill('250');
 await page.getByLabel('Deposit currency (3-letter code)').fill('GBP');
 await page.getByLabel('Deposit status').selectOption('pending');
 await page.getByLabel('Deposit due date').fill('2027-05-10');
 await page.getByLabel('Deposit tracking notes').fill('Confirm the amount against the current offer before payment.');
 await page.getByLabel('Deposit evidence title (optional)').fill('Synthetic deposit instructions');
 await page.getByLabel('Deposit evidence HTTPS reference (optional)').fill('https://university.example/deposit?token=synthetic-private#instructions');
 await page.getByLabel('Offer acceptance deadline').fill('2027-05-01');
 await page.getByLabel('Shared comparison period').fill('First academic year');
 await page.getByLabel('Offer conditions').fill('Subject to final certificate and deposit payment.');
 await page.getByLabel('Your decision notes').fill('Check travel costs before deciding.');
 await page.getByLabel('Source title').fill('Synthetic offer guidance');
 await page.getByLabel('HTTPS source URL').fill('https://university.example/offer');
 await page.getByLabel('Checked on').fill(new Date().toISOString().slice(0,10));
 await page.getByRole('button',{name:'Save private offer details'}).click();
 await page.getByText('Private offer details saved.',{exact:false}).waitFor({state:'visible',timeout:10000});
 await page.getByLabel('Deposit status').selectOption('student_reported_paid');
 await page.getByLabel('Student-reported payment date').fill('2027-05-08');
 await page.getByLabel('Shared comparison period').fill('First academic year');
 await page.getByRole('button',{name:'Save private offer details'}).click();
 await page.getByText('Private offer details saved.',{exact:false}).waitFor({state:'visible',timeout:10000});
 const depositDetails=await student.api.get(`/api/applications/${applicationId}`);const depositBody=await depositDetails.json();const depositEvent=depositBody.events.find(event=>event.event_type==='application.deposit_status_changed');
 if(depositBody.application.deposit_status!=='student_reported_paid'||depositBody.application.deposit_paid_at!=='2027-05-08'||depositBody.application.deposit_evidence_url!=='https://university.example/deposit'||depositEvent?.metadata?.independently_verified!==false)throw new Error('Student-reported deposit status, parameter-stripped reference or unverified audit event was not preserved.');
 const [summaryDownload]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Download summary'}).click()]);
 const summaryPath=await summaryDownload.path();
 if(!summaryPath)throw new Error('Application summary download was not saved by the browser test.');
 const exportedSummary=await readFile(summaryPath,'utf8');
 const missingSummaryFields=[title,'Synthetic browser programme','Synthetic evidence review task','Student-confirmed external submission; not independently verified','ProofPath did not submit or verify it.','12000 GBP','Student reported paid','2027-05-10','2027-05-08','Synthetic deposit instructions','https://university.example/deposit','uploaded files are not included'].filter(value=>!exportedSummary.includes(value));
 if(missingSummaryFields.length)throw new Error(`Application summary omitted expected persisted details or submission limitations (${missingSummaryFields.join(', ')}): ${exportedSummary.slice(0,2000)}`);
 const comparisonCard=page.locator('.application-offer-card').filter({hasText:title});
 await comparisonCard.waitFor({state:'visible',timeout:10000});
 const comparisonText=await comparisonCard.innerText();
 const uncertaintyNotice=await page.locator('.application-offer-comparison > .empty-inline').innerText();
 if(!comparisonText.includes('15,000 GBP')||!comparisonText.includes('12,000 GBP')||!comparisonText.includes('5,000 GBP')||!comparisonText.includes('22,000 GBP')||!comparisonText.toLowerCase().includes('first academic year')||!comparisonText.includes('Check travel costs before deciding.')||!comparisonText.includes('Student reported paid')||!comparisonText.includes('Payment is not independently verified by ProofPath.')||!uncertaintyNotice.includes('student-entered, not independently verified'))throw new Error(`Comparison did not show entered costs, deposit status, the comparable net estimate or its uncertainty labels: ${JSON.stringify({comparisonText,uncertaintyNotice})}`);
 await page.getByLabel('Scholarship currency (3-letter code)').fill('EUR');
 await page.getByRole('button',{name:'Save private offer details'}).click();
 await page.getByText('Unavailable: currencies differ',{exact:true}).waitFor({state:'visible',timeout:10000});
 const mixedCurrencyText=await comparisonCard.innerText();
 if(mixedCurrencyText.includes('22,000 GBP'))throw new Error('A mixed-currency offer still showed a net estimate.');
 await page.getByLabel('Scholarship currency (3-letter code)').fill('GBP');
 await page.getByRole('button',{name:'Save private offer details'}).click();
 await page.getByText('22,000 GBP',{exact:false}).waitFor({state:'visible',timeout:10000});
 const owned=await student.api.get('/api/applications/offers/compare');
 const otherOffers=await other.api.get('/api/applications/offers/compare');
 const ownRows=(await owned.json()).offers,otherRows=(await otherOffers.json()).offers;
 if(ownRows.length!==1||ownRows[0].id!==applicationId||otherRows.length!==0)throw new Error('Offer comparison data was not isolated to the signed-in student.');
 const denied=await other.api.get(`/api/applications/${applicationId}`);
 if(denied.status()!==404)throw new Error(`Another account could access the offer plan (HTTP ${denied.status()}).`);
 await page.setViewportSize({width:390,height:900});await page.waitForTimeout(300);
 const accessibility=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
 if(accessibility.violations.length)throw new Error(`Student offer comparison accessibility violations: ${JSON.stringify(accessibility.violations.map(item=>({id:item.id,impact:item.impact,nodes:item.nodes.map(node=>({target:node.target,html:node.html,summary:node.failureSummary}))})))}`);
 const sizes=[];
 for(const width of [360,390,768,1024,1280,1440]){
  await page.setViewportSize({width,height:900});
  const dimensions=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth}));
  sizes.push({...dimensions,noHorizontalOverflow:dimensions.scrollWidth<=dimensions.width});
 }
 if(sizes.some(size=>!size.noHorizontalOverflow))throw new Error(`Application offer view overflows at a tested width: ${JSON.stringify(sizes)}`);
 await page.setViewportSize({width:390,height:900});
 await page.waitForTimeout(300);
 const sidebar=page.locator('.sidebar');
 const closedBefore=await sidebar.evaluate(element=>({className:element.className,transform:getComputedStyle(element).transform,right:element.getBoundingClientRect().right}));
 if(closedBefore.className.includes('sidebar-open')||closedBefore.right>0)throw new Error(`Mobile navigation obscures page content while closed: ${JSON.stringify(closedBefore)}`);
 await page.getByRole('button',{name:'Open navigation'}).click();
 await page.waitForFunction(()=>{const element=document.querySelector('.sidebar');return !!element&&element.classList.contains('sidebar-open')&&element.getBoundingClientRect().right>0});
 const opened=await sidebar.evaluate(element=>({className:element.className,right:element.getBoundingClientRect().right}));
 if(!opened.className.includes('sidebar-open')||opened.right<=0)throw new Error(`Mobile navigation did not open: ${JSON.stringify(opened)}`);
 await page.getByRole('button',{name:'Close navigation'}).click();
 await page.waitForFunction(()=>{const element=document.querySelector('.sidebar');return !!element&&!element.classList.contains('sidebar-open')&&element.getBoundingClientRect().right<=0});
 summary.mobileSidebar={closedBefore,opened,closedAfter:await sidebar.evaluate(element=>({className:element.className,transform:getComputedStyle(element).transform,right:element.getBoundingClientRect().right}))};
 await page.screenshot({path:resolve(artifactDir,'student-offer-comparison-390.png')});
 await page.setViewportSize({width:1280,height:900});await page.screenshot({path:resolve(artifactDir,'student-offer-comparison-1280.png'),fullPage:true});
 if(runtimeErrors.length)throw new Error(`Browser runtime errors: ${JSON.stringify(runtimeErrors)}`);
 summary.checks.push({name:'student records sourced private offer details and sees side-by-side comparison',pass:true});
 summary.checks.push({name:'student downloads a private application summary with task, offer and honest submission provenance',pass:true});
 summary.checks.push({name:'net estimate is withheld for mixed currencies',pass:true});
 summary.checks.push({name:'cross-account offer privacy and application ownership',pass:true});
 summary.checks.push({name:'responsive application offer viewports',measurements:sizes,pass:true});
 summary.checks.push({name:'mobile navigation drawer opens and closes without obscuring content',pass:true});
 summary.checks.push({name:'student offer workflow passes Axe WCAG 2.1 AA tagged rules',violations:accessibility.violations.length,pass:true});
 summary.browserErrors=runtimeErrors;summary.status='PASS';
 await pageContext.close();
}finally{
 await browser.close();
 await Promise.all([student?.api?.dispose(),other?.api?.dispose()].filter(Boolean));
 const userIds=[student?.id,other?.id].filter(Boolean);
 if(userIds.length)await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])',[userIds]);
 if(opportunityId)await pool.query('DELETE FROM opportunities WHERE id=$1 AND title LIKE $2',[opportunityId,'Synthetic offer comparison %']);
 const residuals=await pool.query(`SELECT
  (SELECT count(*)::int FROM users WHERE id=ANY($1::uuid[])) AS users,
  (SELECT count(*)::int FROM applications WHERE user_id=ANY($1::uuid[])) AS applications,
  (SELECT count(*)::int FROM opportunities WHERE id=$2) AS opportunities`,[userIds,opportunityId??null]);
 summary.cleanup={verified:true,...residuals.rows[0]};
 if(Object.values(residuals.rows[0]).some(count=>count!==0))throw new Error(`Synthetic browser fixtures remain after cleanup: ${JSON.stringify(residuals.rows[0])}`);
 await pool.end();
}
await writeFile(resolve(artifactDir,'application-offers-browser-smoke.json'),`${JSON.stringify(summary,null,2)}\n`);
console.log(JSON.stringify({status:summary.status,checks:summary.checks.length,mobileSidebar:summary.mobileSidebar,artifact:artifactDir},null,2));
if(summary.status!=='PASS')process.exitCode=1;
