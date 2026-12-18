import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { Pool } from 'pg';
import { chromium, request } from 'playwright';

const base=(process.env.PERSONAL_OPPORTUNITIES_BASE??'http://127.0.0.1:4176').replace(/\/$/,'');
const databaseUrl=process.env.DATABASE_URL;
const expectedDatabase=process.env.PERSONAL_OPPORTUNITIES_DATABASE??'proofpath_personal_browser';
const url=new URL(base);
const dbUrl=databaseUrl?new URL(databaseUrl):null;
if(!databaseUrl||!dbUrl||!['127.0.0.1','localhost','::1','[::1]'].includes(dbUrl.hostname)||decodeURIComponent(dbUrl.pathname.slice(1))!==expectedDatabase)throw new Error('Personal opportunity browser QA requires the named disposable loopback database.');
if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||!url.port)throw new Error('Browser QA may only use a local loopback Vite URL.');

const pool=new Pool({connectionString:databaseUrl,max:2});
const api=await request.newContext({baseURL:base});
const run=`${Date.now()}-${randomBytes(4).toString('hex')}`;
const password=`Local-Personal-QA-${randomBytes(18).toString('base64url')}-72!`;
let userId='';
let browser;
const failures=[];

try{
  const identity=await pool.query('SELECT current_database() AS name FROM current_database()');
  assert.equal(identity.rows[0].name,expectedDatabase);
  const csrfResponse=await api.get('/api/auth/csrf');assert.equal(csrfResponse.status(),200);
  const csrf=(await csrfResponse.json()).csrfToken;
  const registration=await api.post('/api/auth/register',{headers:{'x-csrf-token':csrf},data:{email:`personal-browser-${run}@proofpath.invalid`,password,termsAccepted:true}});
  assert.equal(registration.status(),201);userId=String((await registration.json()).user.id);
  const current=await api.get('/api/auth/me');assert.equal((await current.json()).user.role,'student');
  const authenticatedCsrf=await api.get('/api/auth/csrf');assert.equal(authenticatedCsrf.status(),200);const csrfToken=(await authenticatedCsrf.json()).csrfToken;
  const csrfHeaders={'x-csrf-token':csrfToken};
  const authState=await api.storageState();
  const university=(await api.post('/api/personal-opportunities',{headers:csrfHeaders,data:{kind:'university',opportunityName:`Private university ${run}`,countryCode:'CA',personalStatus:'shortlisted'}}));assert.equal(university.status(),201);const universityId=(await university.json()).opportunity.id;
  const scholarship=await api.post('/api/personal-opportunities',{headers:csrfHeaders,data:{kind:'scholarship',opportunityName:`Private scholarship ${run}`,institution:'Student-entered provider',personalNotes:'Student-entered note only.',applicationDeadline:'2031-04-15',personalStatus:'saved'}});assert.equal(scholarship.status(),201);const scholarshipId=(await scholarship.json()).opportunity.id;
  const second=await api.post('/api/personal-opportunities',{headers:csrfHeaders,data:{kind:'programme',opportunityName:`Private programme ${run}`,institution:'Student-entered institution',countryCode:'GB',programmeName:'Student-entered subject',tuitionAmount:15000,tuitionCurrency:'GBP',personalStatus:'researching'}});assert.equal(second.status(),201);const programmeId=(await second.json()).opportunity.id;
  const pathwayResponse=await api.post('/api/study-pathways',{headers:csrfHeaders,data:{title:`Private pathway ${run}`,targetDegreeLevel:"Master's",subject:'Student-entered subject',preferredCountries:['CA']}});assert.equal(pathwayResponse.status(),201);const pathwayId=(await pathwayResponse.json()).pathway.id;
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext({storageState:authState,viewport:{width:390,height:844}});
  const page=await context.newPage();page.on('pageerror',error=>failures.push(error.message));

  await page.goto(`${base}/app/personal-opportunities`);await page.getByRole('heading',{name:'Personal opportunity library'}).waitFor({state:'visible'});
  await page.getByRole('button',{name:/Add opportunity/}).click();
  await page.getByLabel('Opportunity name').fill(`Created in browser ${run}`);
  await page.getByLabel('Institution').fill('Student-entered institution');
  await page.getByRole('button',{name:'Save privately'}).click();
  await page.getByRole('heading',{name:`Created in browser ${run}`}).waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'Personal opportunity detail should fit the 390px viewport.');

  await page.goto(`${base}/app/personal-opportunities/${scholarshipId}`);
  await page.getByRole('heading',{name:`Private scholarship ${run}`}).waitFor({state:'visible'});
  await page.getByLabel('Associated personal university').selectOption(universityId);
  await page.getByRole('button',{name:'Link university'}).click();
  await page.getByText(`Private university ${run}`,{exact:true}).waitFor({state:'visible'});
  await page.getByLabel('Add to your study pathway').selectOption(pathwayId);
  await page.getByRole('button',{name:/Link pathway/}).click();
  await page.getByRole('link',{name:`Private pathway ${run}`}).waitFor({state:'visible'});
  await page.getByLabel('Application pathway · optional').selectOption(pathwayId);
  await page.getByRole('button',{name:'Create application plan'}).click();
  await page.waitForURL(/\/app\/applications\/[0-9a-f-]+$/);
  await page.getByText(`Private scholarship ${run} · student-provided, unverified`).waitFor({state:'visible'});

  await page.goto(`${base}/app/personal-opportunities`);
  await page.getByRole('heading',{name:'Personal opportunity library'}).waitFor({state:'visible'});
  const compareChecks=page.locator('.personal-compare-check input[type="checkbox"]');
  await compareChecks.nth(0).click();
  await page.waitForFunction(()=>new URL(location.href).searchParams.get('ids')?.split(',').filter(Boolean).length===1);
  await page.waitForFunction(()=>document.querySelector('.personal-compare-check input[type="checkbox"]')?.checked===true);
  await compareChecks.nth(1).click();
  await page.waitForFunction(()=>new URL(location.href).searchParams.get('ids')?.split(',').filter(Boolean).length===2);
  await page.waitForFunction(()=>[...document.querySelectorAll('.personal-compare-check input[type="checkbox"]')].filter(input=>input.checked).length===2);
  await page.getByRole('button',{name:/Compare selected/}).click();
  await page.getByRole('heading',{name:'Compare your options'}).waitFor({state:'visible'});
  await page.getByRole('rowheader',{name:'Tuition'}).waitFor({state:'visible'});
  assert.equal(await page.getByText('Unavailable').count()>0,true,'Missing comparison values should be displayed as unavailable.');
  const mobileLayout=await page.evaluate(()=>({viewport:window.innerWidth,document:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll('body *')].map(element=>({element,rect:element.getBoundingClientRect()})).filter(({rect})=>rect.right>window.innerWidth+1).slice(0,8).map(({element,rect})=>({tag:element.tagName,className:typeof element.className==='string'?element.className:'',right:Math.round(rect.right),width:Math.round(rect.width)}))}));
  assert.equal(mobileLayout.document<=mobileLayout.viewport,true,`Comparison content should remain within the mobile viewport: ${JSON.stringify(mobileLayout)}`);
  await page.getByLabel('Comparison name').fill(`Saved browser comparison ${run}`);
  await page.getByRole('button',{name:'Save comparison'}).click();
  await page.getByRole('heading',{name:`Saved browser comparison ${run}`}).waitFor({state:'visible'});
  await page.setViewportSize({width:1280,height:900});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'Saved comparison should fit the 1280px viewport.');
  assert.deepEqual(failures,[],'Browser should not report uncaught JavaScript errors.');
  console.log(JSON.stringify({status:'PASS',database:expectedDatabase,role:'Student',viewportWidths:[390,1280],checks:['create personal opportunity','link scholarship to private university','link to study pathway and create deadline milestone','create application plan','compare personal options','save and revisit comparison'],browserErrors:failures.length}));
  await context.close();
}finally{
  if(browser)await browser.close();
  await api.dispose();
  if(userId)await pool.query('DELETE FROM users WHERE id=$1',[userId]);
  await pool.end();
}
