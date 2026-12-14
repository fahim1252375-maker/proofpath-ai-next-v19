import 'dotenv/config';
import { closeDatabase } from '../db/index.js';
import { processObjectDeletionOnce } from '../src/modules/documents/object-deletion-queue.js';
try {
  const limit=Math.max(1,Math.min(100,Number(process.env.DOCUMENT_OBJECT_DELETE_BATCH_SIZE??20)||20));
  let processed=0;
  for(;processed<limit;processed++){
    const result=await processObjectDeletionOnce();
    if(!result.claimed)break;
    console.log(JSON.stringify({event:'document_object_deletion_finished',status:result.status,attempt:result.attempt}));
  }
  console.log(JSON.stringify({event:'document_object_deletion_batch_finished',processed}));
}finally{await closeDatabase();}
