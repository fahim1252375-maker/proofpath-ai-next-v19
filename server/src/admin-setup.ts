import 'dotenv/config';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { closeDatabase } from '../db/index.js';
import { hashPassword, query } from './lib.js';

if(process.env.NODE_ENV==='production')throw new Error('Local administrator setup is disabled in production.');
if(!stdin.isTTY)throw new Error('Run this command from an interactive local terminal.');
const rl=createInterface({input:stdin,output:stdout});
try{
 console.log('Create a local ProofPath administrator account. No default account or password is provided.');
 const email=(await rl.question('Email: ')).trim().toLowerCase();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('Enter a valid email address.');
 const password=await rl.question('Password (minimum 14 characters): ');
 if(password.length<14||password.length>128)throw new Error('Password must be between 14 and 128 characters.');
 const found=await query`SELECT id FROM users WHERE email=${email}`;
 if(found.length)throw new Error('This email is already registered. Use a different administrator email.');
 const passwordHash=await hashPassword(password);
 const rows=await query`INSERT INTO users(email,password_hash,role,terms_accepted_at) VALUES(${email},${passwordHash},'admin',now()) RETURNING id`;
 await query`INSERT INTO student_profiles(user_id) VALUES(${rows[0].id})`;
 await query`INSERT INTO onboarding_progress(user_id,current_step,completed_at) VALUES(${rows[0].id},'complete',now())`;
 await query`INSERT INTO user_preferences(user_id) VALUES(${rows[0].id})`;
 await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${rows[0].id},'admin.local_setup','user',${rows[0].id},'{}'::jsonb)`;
 console.log(`Local administrator created for ${email}.`);
}finally{rl.close();await closeDatabase();}
