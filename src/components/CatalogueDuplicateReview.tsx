import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { Button, Eyebrow } from './ui';

export type DuplicateReviewData={
  allDuplicateIssues:{issue_id:string;candidate_id:string;canonical_entity_id:string;identity_reason:string;unresolved_conflicts:string;issueHash:string}[];
  duplicateReviews:{issue:{issue_id:string};decision:string|null;resolved:boolean}[];
  reviewSources:{id:string;title:string;url:string;sha256:string}[];
};

export function CatalogueDuplicateReview({data,base,onSaved}:{data:DuplicateReviewData;base:string;onSaved:()=>void}){
  const [issueId,setIssueId]=useState(''),[sourceId,setSourceId]=useState('');
  const [decision,setDecision]=useState('REQUEST_MORE_EVIDENCE'),[rationale,setRationale]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const issue=data.allDuplicateIssues.find(i=>i.issue_id===issueId),source=data.reviewSources.find(s=>s.id===sourceId);
  async function save(e:FormEvent){
    e.preventDefault();if(!issue||!source||rationale.trim().length<5)return;
    setBusy(true);setError('');
    try{
      await api(base+'/duplicate-decision',{method:'POST',body:JSON.stringify({issueId,issueHash:issue.issueHash,sourceId,
        snapshotSha256:source.sha256,decision,rationale:rationale.trim()})});
      setRationale('');setIssueId('');setSourceId('');setDecision('REQUEST_MORE_EVIDENCE');onSaved();
    }catch(cause){setError(cause instanceof Error?cause.message:'Could not record the duplicate review.');}
    finally{setBusy(false);}
  }
  return <section className="catalogue-lifecycle-panel">
    <div><Eyebrow>IDENTITY REVIEW</Eyebrow><h4>Historical duplicate relationships</h4></div>
    {data.duplicateReviews.length?data.duplicateReviews.map(r=><p key={r.issue.issue_id} className="catalogue-muted">{r.issue.issue_id} · {r.decision??'Pending'} · {r.resolved?'Resolved':'Blocked'}</p>):<p className="catalogue-muted">No historical issue is linked by the record identity. Check the historical list for alternate identities.</p>}
    <form className="catalogue-review-form" onSubmit={e=>void save(e)}>
      <label className="field"><span>Historical issue to review</span><select required value={issueId} onChange={e=>setIssueId(e.target.value)}><option value="">Select an issue</option>{data.allDuplicateIssues.map(i=><option key={i.issue_id} value={i.issue_id}>{i.issue_id} · {i.candidate_id} · {i.canonical_entity_id}</option>)}</select></label>
      {issue&&<><p>{issue.identity_reason}</p><p>{issue.unresolved_conflicts}</p></>}
      <label className="field"><span>Current official snapshot for this record</span><select required value={sourceId} onChange={e=>setSourceId(e.target.value)}><option value="">Select a reviewed source</option>{data.reviewSources.map(s=><option key={s.id} value={s.id}>{s.title} · {s.url}</option>)}</select></label>
      {source&&<small>SHA-256: {source.sha256}</small>}
      <label className="field"><span>Decision</span><select value={decision} onChange={e=>setDecision(e.target.value)}><option value="REQUEST_MORE_EVIDENCE">Request more evidence</option><option value="CONFIRM_DUPLICATE">Confirm duplicate and keep blocked</option><option value="REJECT_DUPLICATE">Reject proposed duplicate link</option></select></label>
      <label className="field"><span>Identity rationale</span><textarea required minLength={5} maxLength={2000} value={rationale} onChange={e=>setRationale(e.target.value)}/></label>
      <Button type="submit" disabled={busy||!issue||!source||rationale.trim().length<5}>Append identity decision</Button>
    </form>
    {error&&<p role="alert" className="catalogue-error">{error}</p>}
  </section>;
}
