import { useEffect, useState } from 'react';
import { CheckCircle2, CircleAlert, LockKeyhole, RefreshCw, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { Button, Eyebrow } from './ui';
import { CatalogueSupportingFactsPanel } from './CatalogueSupportingFactsPanel';
import { CatalogueDuplicateReview, type DuplicateReviewData } from './CatalogueDuplicateReview';
import './catalogue-lifecycle.css';

type RecordType = 'universities' | 'programs' | 'scholarships';
type GateName = 'VERIFIED' | 'IMPORT_READY' | 'APPROVED' | 'PUBLISHED';
type Gate = { state: string; allowed: boolean; reasons: string[] };
type GateResponse = DuplicateReviewData & {
  record: { type: RecordType; id: string; label: string; lifecycleState: string };
  evaluation: { currentState: string; highestAllowedState: string; promotionBlocked: boolean; gates: Record<GateName, Gate> };
};
const labels: GateName[] = ['VERIFIED','IMPORT_READY','APPROVED','PUBLISHED'];
const missingHumanApproval = 'Separate human approval has not been recorded.';
const missingPublicationAuthorization = 'Separate publication authorization has not been recorded.';
const missingFinalValidation = 'Final publication validation has not passed.';

export function CatalogueLifecyclePanel({type,id,onComplete}:{type:RecordType;id:string;onComplete:()=>void}){
  const [data,setData]=useState<GateResponse|null>(null);
  const [rationale,setRationale]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  async function refresh(){
    try{setData(await api<GateResponse>('/admin/catalogue-gates/'+type+'/'+id));setError('');}
    catch(cause){setError(cause instanceof Error?cause.message:'Could not load publication gates.');}
  }
  useEffect(()=>{void refresh()},[type,id]);
  const state=data?.evaluation.currentState||'CANDIDATE';
  const approvalReady=Boolean(data&&state==='IMPORT_READY'&&data.evaluation.gates.APPROVED.reasons.every(x=>x===missingHumanApproval));
  const publicationPrerequisitesReady=Boolean(data&&state==='APPROVED'&&data.evaluation.gates.PUBLISHED.reasons.every(x=>x===missingPublicationAuthorization||x===missingFinalValidation));
  const finalValidationReady=Boolean(data&&state==='APPROVED'&&data.evaluation.gates.PUBLISHED.reasons.length===1&&data.evaluation.gates.PUBLISHED.reasons[0]===missingFinalValidation);
  async function transition(targetState:'VERIFIED'|'IMPORT_READY'|'APPROVED'|'PUBLISHED'){
    if(!rationale.trim())return;
    setBusy(true);setError('');setNotice('');
    try{
      await api('/admin/catalogue-gates/'+type+'/'+id+'/transition',{method:'POST',body:JSON.stringify({targetState,requestKey:crypto.randomUUID(),rationale:rationale.trim()})});
      setNotice('Lifecycle moved to '+targetState+'.');setRationale('');await refresh();onComplete();
    }catch(cause){setError(cause instanceof Error?cause.message:'Lifecycle transition was blocked.');}
    finally{setBusy(false);}
  }
  async function decide(decisionType:'APPROVE_RECORD'|'AUTHORIZE_PUBLICATION'|'FINAL_VALIDATION_PASSED'){
    if(!rationale.trim())return;
    setBusy(true);setError('');setNotice('');
    try{
      await api('/admin/catalogue-gates/'+type+'/'+id+'/decision',{method:'POST',body:JSON.stringify({decisionType,requestKey:crypto.randomUUID(),rationale:rationale.trim()})});
      setNotice(decisionType==='APPROVE_RECORD'?'Human record approval was appended to the reviewer ledger.':decisionType==='AUTHORIZE_PUBLICATION'?'Publication authorization was appended to the reviewer ledger.':'Server-side final validation passed and was recorded.');
      setRationale('');await refresh();onComplete();
    }catch(cause){setError(cause instanceof Error?cause.message:'The lifecycle decision was not recorded.');}
    finally{setBusy(false);}
  }
  return <section className="catalogue-lifecycle-panel" aria-labelledby="catalogue-lifecycle-title">
    <div className="catalogue-lifecycle-heading"><div><Eyebrow>PROTECTED PUBLICATION LIFECYCLE</Eyebrow><h4 id="catalogue-lifecycle-title">Evidence gates</h4></div><Button type="button" variant="ghost" disabled={busy} onClick={()=>void refresh()}><RefreshCw size={13}/> Refresh</Button></div>
    {data&&<p className="catalogue-lifecycle-state">Current state: <b>{state.replaceAll('_',' ')}</b> · highest allowed: <b>{data.evaluation.highestAllowedState.replaceAll('_',' ')}</b></p>}
    {data&&<ol className="catalogue-lifecycle-gates">{labels.map(name=>{const gate=data.evaluation.gates[name];return <li key={name} className={gate.allowed?'is-allowed':'is-blocked'}><span>{gate.allowed?<CheckCircle2 size={15}/>:<LockKeyhole size={15}/>}</span><div><b>{name.replaceAll('_',' ')}</b>{gate.reasons.length>0&&<ul>{gate.reasons.map(reason=><li key={reason}>{reason}</li>)}</ul>}</div></li>})}</ol>}
    {(state==='CANDIDATE'||state==='VERIFIED')&&data?.evaluation.gates[state==='CANDIDATE'?'VERIFIED':'IMPORT_READY'].allowed&&<Button type="button" disabled={busy||rationale.trim().length<5} onClick={()=>void transition(state==='CANDIDATE'?'VERIFIED':'IMPORT_READY')}>{state==='CANDIDATE'?'Mark verified':'Mark import-ready'}</Button>}
    {approvalReady&&<Button type="button" disabled={busy||rationale.trim().length<5} onClick={()=>void decide('APPROVE_RECORD')}><ShieldCheck size={14}/> Record human approval</Button>}
    {state==='IMPORT_READY'&&data?.evaluation.gates.APPROVED.allowed&&<Button type="button" disabled={busy||rationale.trim().length<5} onClick={()=>void transition('APPROVED')}>Advance to approved state</Button>}
    {publicationPrerequisitesReady&&!data?.evaluation.gates.PUBLISHED.allowed&&<Button type="button" disabled={busy||rationale.trim().length<5} onClick={()=>void decide('AUTHORIZE_PUBLICATION')}>Authorize publication</Button>}
    {finalValidationReady&&<Button type="button" disabled={busy||rationale.trim().length<5} onClick={()=>void decide('FINAL_VALIDATION_PASSED')}><CheckCircle2 size={14}/> Run final validation</Button>}
    {data?.evaluation.gates.PUBLISHED.allowed&&state==='APPROVED'&&<Button type="button" disabled={busy||rationale.trim().length<5} onClick={()=>void transition('PUBLISHED')}><ShieldCheck size={14}/> Publish this record</Button>}
    {data&&state==='IMPORT_READY'&&!approvalReady&&<p className="catalogue-lifecycle-note"><CircleAlert size={14}/>Resolve every listed gate blocker before record approval.</p>}
    {data&&state==='APPROVED'&&!publicationPrerequisitesReady&&!data.evaluation.gates.PUBLISHED.allowed&&<p className="catalogue-lifecycle-note"><CircleAlert size={14}/>Resolve the listed publication blockers before authorization or final validation.</p>}
    {error&&<p className="catalogue-error" role="alert">{error}</p>}{notice&&<p className="catalogue-notice" role="status">{notice}</p>}
    <label className="field"><span>Reviewer rationale for the next action</span><textarea rows={2} minLength={5} maxLength={2000} value={rationale} onChange={e=>setRationale(e.target.value)} placeholder="Explain the evidence and reason for this lifecycle action."/></label>
    <p className="catalogue-lifecycle-note">Every decision is authenticated, append-only and linked to the latest source snapshot hash. Publication remains unavailable until all gates pass.</p>
    {data&&state!=='PUBLISHED'&&<CatalogueDuplicateReview data={data} base={'/admin/catalogue-gates/'+type+'/'+id} onSaved={()=>{void refresh();onComplete();}}/>}
    {type!=='universities'&&<CatalogueSupportingFactsPanel key={type+id} type={type} id={id} onChanged={()=>{void refresh();onComplete();}}/>}
  </section>;
}
