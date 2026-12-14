import 'dotenv/config';
import { closeDatabase } from '../db/index.js';
import { runDocumentScanWorkerOnce } from '../src/modules/documents/scan-queue.js';

const limit=Math.max(1,Math.min(100,Number(process.env.DOCUMENT_SCAN_BATCH_SIZE??20)||20));
try {
  let processed=0;
  for(;processed<limit;processed++) {
    const result=await runDocumentScanWorkerOnce();
    if(!result.claimed)break;
    console.log(JSON.stringify({event:'document_scan_job_finished',jobId:result.jobId,status:result.status,attempt:result.attempt}));
  }
  console.log(JSON.stringify({event:'document_scan_batch_finished',processed,worker:'clamav',configured:process.env.DOCUMENT_MALWARE_SCAN_ENABLED==='true'}));
} finally { await closeDatabase(); }
