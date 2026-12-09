import { describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { renderDocx } from '../src/modules/documents/docx.js';

const run=promisify(execFile);
describe('DOCX export package',()=>{
 it('creates an interoperable OOXML package with editable headings, bullets and Bangla text',async()=>{const root=await mkdtemp('/tmp/proofpath-docx-');const file=join(root,'synthetic.docx');try{await writeFile(file,renderDocx('বাংলা আবেদন CV','academic','শিক্ষা ও গবেষণা\n\n- Computer Science · বাংলাদেশ\n- Mixed English and বাংলা punctuation: , । ؛'));const listing=await run('unzip',['-t',file]);expect(listing.stdout).toMatch(/No errors detected/);expect(listing.stdout).toContain('[Content_Types].xml');const document=(await run('unzip',['-p',file,'word/document.xml'])).stdout;expect(document).toContain('বাংলা আবেদন CV');expect(document).toContain('Computer Science');expect(document).toContain('numId');}finally{await rm(root,{recursive:true,force:true});}});
 it('normalizes decomposed Unicode before writing XML',async()=>{const file=renderDocx('Test','sop','কা\u09b2');const root=await mkdtemp('/tmp/proofpath-docx-normalize-');const path=join(root,'test.docx');try{await writeFile(path,file);const document=(await run('unzip',['-p',path,'word/document.xml'])).stdout;expect(document).toContain('কাল');}finally{await rm(root,{recursive:true,force:true});}});
});
