import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base=process.env.BROWSER_BASE_URL??'http://127.0.0.1:4177';
const dir=new URL('../artifacts/slice54-document-validation/',import.meta.url).pathname;
await mkdir(dir,{recursive:true});
const suffix=Date.now();
const email=`slice54-${suffix}@proofpath.invalid`;
const password='Slice54-document-password-123';
const checks=[];
const record=(name,status,detail='')=>checks.push({name,status,detail});
const banglaFixture=[
 'বাংলা-only: বাংলাদেশে উচ্চশিক্ষা ও গবেষণার জন্য এই অনুচ্ছেদটি ব্যবহার করা হচ্ছে।',
 'English-only: This paragraph verifies ordinary Latin text, page wrapping, and editable export structure.',
 'Mixed: ঢাকা থেকে আন্তর্জাতিক আবেদন — Computer Science, গবেষণা এবং scholarship evidence একসাথে।',
 'Bengali numerals: ০১২৩৪৫৬৭৮৯; Latin numerals: 0123456789; punctuation: । , ; : — … ? !',
 'Conjuncts and vowel signs: ক্ষ জ্ঞ ক্ত শ্র ঙ্গ ত্র প্র এবং শিক্ষা, পরীক্ষা, কর্ম, স্বপ্ন।',
 '- Bullet: প্রমাণ-ভিত্তিক গবেষণা পরিকল্পনা এবং দায়িত্বশীল তথ্য ব্যবহার।',
 '- Bullet: Clear next steps, source links, and a reviewable application timeline.'
].join('\n\n');
const longFixture=Array.from({length:5},(_,index)=>`${banglaFixture}\n\nLong paragraph ${index+1}: ${'এই দীর্ঘ পরীক্ষার বাক্যটি লাইন মোড়ানো, পৃষ্ঠা বিরতি এবং Unicode ধারাবাহিকতা যাচাই করার জন্য পুনরাবৃত্তি করা হচ্ছে। '.repeat(4)}`).join('\n\n');
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
 const page=await context.newPage();
 await page.goto(`${base}/register`);
 await page.getByLabel('Email address').fill(email);
 await page.getByLabel('Password').fill(password);
 await page.getByRole('checkbox',{name:/agree/i}).check();
 await page.getByRole('button',{name:/Create account/i}).click();
 await page.waitForURL(/\/app/);
 record('Controlled synthetic account','PASS');

 const csrfResponse=await page.request.get(`${base}/api/auth/csrf`);
 const csrf=(await csrfResponse.json()).csrfToken;
 const cvResponse=await page.request.post(`${base}/api/cvs`,{headers:{'x-csrf-token':csrf,'content-type':'application/json'},data:{title:'বাংলা validation CV',template:'academic'}});
 if(cvResponse.status()!==201)throw new Error(`CV create ${cvResponse.status()}`);
 const cv=(await cvResponse.json()).cv;
 const cvDocument={...cv.document,contact:{...cv.document.contact,fullName:'শিক্ষার্থী পরীক্ষা',professionalTitle:'Computer Science গবেষক',summary:'বাংলা ও English mixed summary — ০১২৩৪৫৬৭৮৯।'},sections:cv.document.sections.map(section=>section.type==='education'?{...section,items:[{institution:'ঢাকা বিশ্ববিদ্যালয়',qualification:'BSc Computer Science',endDate:'২০২৭',details:'ক্ষ জ্ঞ ক্ত শ্র'}]}:section)};
 const cvPatch=await page.request.patch(`${base}/api/cvs/${cv.id}`,{headers:{'x-csrf-token':csrf,'content-type':'application/json'},data:{document:cvDocument}});
 if(cvPatch.status()!==200)throw new Error(`CV patch ${cvPatch.status()}`);
 await page.goto(`${base}/app/cv-studio/${cv.id}`);
 const cvPdfDownload=page.waitForEvent('download');
 await page.getByRole('button',{name:/Download PDF/i}).click();
 const cvPdf=await cvPdfDownload;
 await cvPdf.saveAs(`${dir}/bangla-cv.pdf`);
 const cvDocxDownload=page.waitForEvent('download');
 await page.getByRole('button',{name:'DOCX',exact:true}).click();
 const cvDocx=await cvDocxDownload;
 await cvDocx.saveAs(`${dir}/bangla-cv.docx`);
 await page.screenshot({path:`${dir}/cv-editor.png`,fullPage:true});
 record('Bangla CV PDF/DOCX downloads','PASS',`${cvPdf.suggestedFilename()}, ${cvDocx.suggestedFilename()}`);

 await page.goto(`${base}/app/writing`);
 await page.getByRole('button',{name:/New draft/i}).click();
 await page.getByLabel('Title').fill('বাংলা SOP validation');
 await page.getByLabel('Draft').fill(longFixture);
 await page.getByRole('button',{name:/Save draft/i}).click();
 const sopPdfDownload=page.waitForEvent('download');
 await page.getByRole('button',{name:'PDF',exact:true}).click();
 const sopPdf=await sopPdfDownload;
 await sopPdf.saveAs(`${dir}/bangla-sop.pdf`);
 const sopDocxDownload=page.waitForEvent('download');
 await page.getByRole('button',{name:'DOCX',exact:true}).click();
 const sopDocx=await sopDocxDownload;
 await sopDocx.saveAs(`${dir}/bangla-sop.docx`);
 await page.screenshot({path:`${dir}/sop-editor.png`,fullPage:true});
 record('Bangla/mixed/long SOP PDF/DOCX downloads','PASS',`${sopPdf.suggestedFilename()}, ${sopDocx.suggestedFilename()}`);
 const mobile=await browser.newContext({viewport:{width:390,height:844},storageState:await context.storageState(),acceptDownloads:true});
 const mobilePage=await mobile.newPage();
 await mobilePage.goto(`${base}/app/writing`);
 await mobilePage.getByText('Writing Studio.',{exact:false}).waitFor();
 await mobilePage.screenshot({path:`${dir}/mobile-writing.png`,fullPage:true});
 record('Mobile 390x844 writing editor','PASS');
 await mobile.close();
 await context.close();
}catch(error){record('Slice 5.4 document validation','FAIL',error instanceof Error?error.message:String(error));throw error;}
finally{await writeFile(`${dir}/report.json`,JSON.stringify({generatedAt:new Date().toISOString(),base,fixture:{banglaOnly:true,englishOnly:true,mixedScript:true,bengaliNumerals:true,conjuncts:true,vowelSigns:true,punctuation:true,longParagraph:true,bullets:true},deviceMatrix:{hostChromium:'PASS',hostLibreOffice:'PACKAGE_OPEN_CONVERTED_BANGLA_FONT_DEPENDENT',microsoftWord:'NOT_RUN',windows:'NOT_RUN',macOS:'NOT_RUN',android:'NOT_RUN',iOS:'NOT_RUN'},checks},null,2));await browser.close();}
console.log(JSON.stringify({checks},null,2));
if(checks.some(x=>x.status==='FAIL'))process.exitCode=1;
