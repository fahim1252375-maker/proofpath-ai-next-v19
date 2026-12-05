import 'dotenv/config';
import { createApp } from './app.js';
import { closeDatabase, pool } from '../db/index.js';
const port=Number(process.env.PORT)||3001;
const app=createApp();
const host=process.env.HOST??(process.env.NODE_ENV==='production'?'0.0.0.0':'127.0.0.1');
const server=app.listen(port,host,()=>console.log(`ProofPath API listening on ${host}:${port}`));
async function stop(){server.close(async()=>{await closeDatabase();process.exit(0);});setTimeout(()=>process.exit(1),10_000).unref();}
process.on('SIGTERM',stop);process.on('SIGINT',stop);
export {app,server,pool};
