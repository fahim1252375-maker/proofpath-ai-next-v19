import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base=process.env.BROWSER_BASE_URL??'http://127.0.0.1:4175';
const artifactDir=new URL('../artifacts/slice51-browser/',import.meta.url).pathname;
await mkdir(artifactDir,{recursive:true});
const suffix=Date.now();
const student={email:`slice51-student-${suffix}@proofpath.invalid`,password:'Slice51-browser-password-123'};
const checks=[];const record=(name,status,detail='')=>checks.push({name,status,detail});
const browser=await chromium.launch({headless:true});
try{
 const desktop=await browser.newContext({viewport:{width:1440,height:1000}});const page=await desktop.newPage();
 await page.goto(`${base}/register`);await page.getByLabel('Email address').fill(student.email);await page.getByLabel('Password').fill(student.password);await page.getByRole('checkbox',{name:/agree/i}).check();await page.getByRole('button',{name:/Create account/i}).click();await page.waitForURL(/\/app/);record('Registration and terms acceptance','PASS');
 for(const [path,expected,name] of [['/app/documents','Document Vault','Private Document Vault'],['/app/writing','Writing Studio','Writing Studio'],['/app/applications','Application command center','Application Command Center'],['/app/readiness','Application readiness','Readiness engine']]){await page.goto(`${base}${path}`);await page.getByText(expected,{exact:false}).first().waitFor();await page.screenshot({path:`${artifactDir}/${name.replace(/[^a-z0-9]+/gi,'-').toLowerCase()}.png`,fullPage:true});record(name,'PASS',path);}
 await page.goto(`${base}/app/documents`);await page.getByText('private vault',{exact:false}).first().waitFor();record('Authenticated student route persistence','PASS');
 await page.getByLabel('Sign out').evaluate(el=>el.click());await page.waitForURL(/\/login/);record('Logout','PASS');
 const forgot=await desktop.newPage();await forgot.goto(`${base}/forgot-password`);await forgot.getByText('Reset your password',{exact:false}).waitFor();record('Password recovery UI','PASS');await forgot.screenshot({path:`${artifactDir}/password-recovery.png`,fullPage:true});
 await forgot.goto(`${base}/verify-email?token=invalid-token-123456789`);await forgot.getByText(/invalid or expired/i).waitFor();record('Invalid verification link handling','PASS');
 const mobile=await browser.newContext({viewport:{width:390,height:844}});const mobilePage=await mobile.newPage();await mobilePage.goto(`${base}/register`);await mobilePage.getByLabel('Email address').waitFor();await mobilePage.screenshot({path:`${artifactDir}/mobile-registration.png`,fullPage:true});record('Mobile auth layout','PASS','390x844');await mobile.close();await desktop.close();
}catch(error){record('Slice 5.1 browser smoke','FAIL',error instanceof Error?error.message:String(error));throw error;}finally{await writeFile(`${artifactDir}/report.json`,JSON.stringify({generatedAt:new Date().toISOString(),base,checks},null,2));await browser.close();}
console.log(JSON.stringify({checks},null,2));if(checks.some(x=>x.status==='FAIL'))process.exitCode=1;
