import { afterEach, describe, expect, it, vi } from 'vitest';

const {clientQuery,poolQuery,release}=vi.hoisted(()=>({clientQuery:vi.fn(),poolQuery:vi.fn(),release:vi.fn()}));
vi.mock('../db/index.js',()=>({pool:{connect:async()=>({query:clientQuery,release}),query:poolQuery}}));

import { processObjectDeletionOnce } from '../src/modules/documents/object-deletion-queue.js';

describe('provider-aware private object deletion worker',()=>{
  afterEach(()=>{clientQuery.mockReset();poolQuery.mockReset();release.mockReset();});

  it('routes filesystem jobs to the local provider and records completion',async()=>{
    const job={id:'00000000-0000-4000-8000-000000000001',object_key:'private/00000000-0000-4000-8000-000000000002',storage_provider:'filesystem',attempt_count:1};
    clientQuery
      .mockResolvedValueOnce({rows:[]})
      .mockResolvedValueOnce({rows:[]})
      .mockResolvedValueOnce({rows:[job],rowCount:1})
      .mockResolvedValueOnce({rows:[]});
    const deleteObject=vi.fn().mockResolvedValue(undefined);

    await expect(processObjectDeletionOnce(deleteObject)).resolves.toMatchObject({claimed:true,status:'deleted',attempt:1});
    expect(deleteObject).toHaveBeenCalledWith(job.object_key,{provider:'filesystem'});
    expect(poolQuery).toHaveBeenCalledWith(expect.stringContaining("status='deleted'"),[job.id]);
    expect(release).toHaveBeenCalledOnce();
  });
});
