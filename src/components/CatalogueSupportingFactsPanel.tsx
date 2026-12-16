import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { Button, Eyebrow } from './ui';

type Kind = 'rule'|'track'|'cycle';
type Source = {id:string;title:string;url:string;freshness_status:string};
type Fact = {id:string;source_id:string|null;factHash:string;snapshotSha256:string|null;[key:string]:unknown};
type Data = {sources:Source[];rules:Fact[];tracks:Fact[];cycles:Fact[]};
type Decision = 'APPROVE_CLAIM'|'REJECT_CLAIM'|'REQUEST_MORE_EVIDENCE';
const levels=['undergraduate','masters','doctorate','one_tier','postdoctoral','other','unknown'];

function FactReview({kind,fact,base,onSaved,onEdit}:{kind:Kind;fact:Fact;base:string;onSaved:()=>void;onEdit:()=>void}){
 const [decision,setDecision]=useState<Decision>('REQUEST_MORE_EVIDENCE');
 const [rationale,setRationale]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 async function save(){
  if(!fact.snapshotSha256||rationale.trim().length<5)return;
  setBusy(true);setError('');
  try{
   await api(base+'/'+kind+'/'+fact.id+'/review',{method:'POST',body:JSON.stringify({decision,rationale:rationale.trim(),snapshotSha256:fact.snapshotSha256,factHash:fact.factHash})});
   setRationale('');onSaved();
  }catch(e){setError(e instanceof Error?e.message:'Could not record this review.');}
  finally{setBusy(false);}
 }
 const label=kind==='rule'?String(fact.rule_type)+' · '+String(fact.operator)+' · '+String(fact.value_text)
  :kind==='track'?String(fact.track_name)+' · '+String(fact.degree_level)
  :String(fact.cycle_code)+' · '+String(fact.entry_year)+' · '+String(fact.cycle_status);
 return <article className="catalogue-review-form">
  <b>{label}</b><small>{kind} · {fact.id}</small>
  {kind==='rule'&&<p>Countries: {Array.isArray(fact.countries)?fact.countries.map(c=>String(c.country_code)+' '+String(c.treatment)).join(', ')||'None stated':'None stated'}</p>}
  {kind==='cycle'&&<p>Deadline: {String(fact.application_closes_date||'Not stated')} · Application: {String(fact.application_url||'Not stated')}</p>}
  <small>State: {String(fact.verification_status|| (fact.source_checked_at?'officially verified':'unverified'))} · source {fact.source_id||'missing'}</small>
  <Button type="button" variant="secondary" onClick={onEdit}>Correct this {kind}</Button>
  {fact.snapshotSha256?<><small>Snapshot SHA-256: {fact.snapshotSha256}</small>
   <label className="field"><span>Decision</span><select value={decision} onChange={e=>setDecision(e.target.value as Decision)}>
    <option value="REQUEST_MORE_EVIDENCE">Request more evidence</option><option value="REJECT_CLAIM">Reject</option><option value="APPROVE_CLAIM">Approve this fact</option>
   </select></label>
   <label className="field"><span>Review rationale</span><textarea value={rationale} onChange={e=>setRationale(e.target.value)} maxLength={2000}/></label>
   <Button type="button" disabled={busy||rationale.trim().length<5} onClick={()=>void save()}>Append fact decision</Button>
  </>:<p className="catalogue-muted">Verify the attached official source snapshot before reviewing this fact.</p>}
  {error&&<p role="alert" className="catalogue-error">{error}</p>}
 </article>;
}

export function CatalogueSupportingFactsPanel({type,id,onChanged}:{type:'programs'|'scholarships';id:string;onChanged:()=>void}){
 const base='/admin/catalogue/supporting-facts/'+type+'/'+id;
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [kind,setKind]=useState<'rule'|'track'|'cycle'>('rule');
 const [sourceId,setSourceId]=useState(''),[trackId,setTrackId]=useState('');
 const [ruleType,setRuleType]=useState('citizenship'),[operator,setOperator]=useState('one_of');
 const [countries,setCountries]=useState(''),[valueText,setValueText]=useState('');
 const [trackName,setTrackName]=useState(''),[level,setLevel]=useState('unknown');
 const [code,setCode]=useState(''),[year,setYear]=useState(''),[cycleStatus,setCycleStatus]=useState('unknown');
 const [deadlineState,setDeadlineState]=useState('unknown'),[deadline,setDeadline]=useState(''),[url,setUrl]=useState('');
 const [editing,setEditing]=useState<{kind:Kind;id:string;hash:string}|null>(null);
 function clearForm(){
  setEditing(null);setValueText('');setCountries('');setTrackName('');setCode('');setYear('');setDeadline('');setUrl('');setSourceId('');setTrackId('');
 }
 function edit(kind:Kind,fact:Fact){
  setEditing({kind,id:fact.id,hash:fact.factHash});setKind(kind);setSourceId(fact.source_id??'');setTrackId(String(fact.track_id??fact.scholarship_track_id??''));
  if(kind==='rule'){
   setRuleType(String(fact.rule_type??'citizenship'));setOperator(String(fact.operator??'one_of'));setValueText(String(fact.value_text??''));
   setCountries(Array.isArray(fact.countries)?fact.countries.map(c=>String(c.country_code).trim()).join(', '):'');
  }else if(kind==='track'){
   setTrackName(String(fact.track_name??''));setLevel(String(fact.degree_level??'unknown'));
  }else{
   setCode(String(fact.cycle_code??''));setYear(String(fact.entry_year??''));setCycleStatus(String(fact.cycle_status??'unknown'));
   setDeadlineState(String(fact.deadline_state??'unknown'));setDeadline(String(fact.application_closes_date??'').slice(0,10));setUrl(String(fact.application_url??''));
  }
 }
 async function load(){try{setData(await api<Data>(base));setError('');}catch(e){setError(e instanceof Error?e.message:'Could not load supporting facts.');}}
 useEffect(()=>{void load();},[base]);
 async function create(e:FormEvent){
  e.preventDefault();setBusy(true);setError('');
  try{
   const payload=kind==='track'?{sourceId,name:trackName,degreeLevel:level}
    :kind==='cycle'?{sourceId,trackId,code,entryYear:Number(year),status:cycleStatus,deadlineState,deadlineDate:deadlineState==='published'?deadline:null,applicationUrl:url||null}
    :{sourceId,...(type==='scholarships'?{trackId}:{}),ruleType,operator,valueText,countries:operator==='not_required'?[]:countries.split(',').map(v=>v.trim().toUpperCase()).filter(Boolean).map(countryCode=>({countryCode,treatment:operator==='none_of'?'excluded':'included'}))};
   if(editing)await api(base+'/'+editing.kind+'/'+editing.id,{method:'PATCH',body:JSON.stringify({factHash:editing.hash,values:payload})});
   else await api(base+'/'+(kind==='rule'?'rules':kind==='track'?'tracks':'cycles'),{method:'POST',body:JSON.stringify(payload)});
   clearForm();
   await load();onChanged();
  }catch(cause){setError(cause instanceof Error?cause.message:'Could not create supporting fact.');}
  finally{setBusy(false);}
 }
 function reviewed(){void load();onChanged();}
 const trackSelect=<label className="field"><span>Scholarship track</span><select required value={trackId} onChange={e=>setTrackId(e.target.value)}><option value="">Select a track</option>{data?.tracks.map(t=><option key={t.id} value={t.id}>{String(t.track_name)} · {String(t.degree_level)}</option>)}</select></label>;
 return <section className="catalogue-lifecycle-panel">
  <div><Eyebrow>STRUCTURED EVIDENCE</Eyebrow><h4>Eligibility and award cycles</h4></div>
  <p className="catalogue-muted">Add only facts stated by the source. Each fact requires its own review against a retained official snapshot.</p>
  {error&&<p role="alert" className="catalogue-error">{error}</p>}
  <form onSubmit={e=>void create(e)} className="catalogue-review-form">
   <label className="field"><span>Fact type</span><select disabled={Boolean(editing)} value={kind} onChange={e=>{setKind(e.target.value as typeof kind);setTrackId('');}}>
    <option value="rule">Country rule</option>{type==='scholarships'&&<><option value="track">Award track</option><option value="cycle">Award cycle</option></>}
   </select></label>
   <label className="field"><span>Record source</span><select required value={sourceId} onChange={e=>setSourceId(e.target.value)}><option value="">Select a source</option>{data?.sources.map(s=><option key={s.id} value={s.id}>{s.title} · {s.freshness_status}</option>)}</select></label>
   {kind==='rule'&&<>
    {type==='scholarships'&&trackSelect}
    <label className="field"><span>Rule type</span><select value={ruleType} onChange={e=>setRuleType(e.target.value)}><option value="citizenship">Citizenship</option><option value="residency">Residency</option></select></label>
    <label className="field"><span>Source rule</span><select value={operator} onChange={e=>setOperator(e.target.value)}><option value="one_of">Included countries</option><option value="none_of">Excluded countries</option><option value="equals">One country</option><option value="not_required">No country restriction stated explicitly</option></select></label>
    {operator!=='not_required'&&<label className="field"><span>ISO country codes, comma separated</span><input required value={countries} onChange={e=>setCountries(e.target.value)} placeholder="BD, …"/></label>}
    <label className="field"><span>Exact source rule text</span><textarea required minLength={2} value={valueText} onChange={e=>setValueText(e.target.value)}/></label>
   </>}
   {kind==='track'&&<><label className="field"><span>Track name</span><input required value={trackName} onChange={e=>setTrackName(e.target.value)}/></label><label className="field"><span>Degree level</span><select value={level} onChange={e=>setLevel(e.target.value)}>{levels.map(l=><option key={l}>{l}</option>)}</select></label></>}
   {kind==='cycle'&&<>{trackSelect}
    <label className="field"><span>Cycle code</span><input required value={code} onChange={e=>setCode(e.target.value)}/></label>
    <label className="field"><span>Entry year</span><input required type="number" min="2000" max="2100" value={year} onChange={e=>setYear(e.target.value)}/></label>
    <label className="field"><span>Cycle status</span><select value={cycleStatus} onChange={e=>setCycleStatus(e.target.value)}>{['unknown','announced','upcoming','open','closed','cancelled'].map(s=><option key={s}>{s}</option>)}</select></label>
    <label className="field"><span>Deadline status</span><select value={deadlineState} onChange={e=>setDeadlineState(e.target.value)}>{['unknown','published','unannounced','rolling'].map(s=><option key={s}>{s}</option>)}</select></label>
    {deadlineState==='published'&&<label className="field"><span>Published deadline date</span><input required type="date" value={deadline} onChange={e=>setDeadline(e.target.value)}/></label>}
    <label className="field"><span>Official application URL, if stated</span><input type="url" value={url} onChange={e=>setUrl(e.target.value)}/></label>
   </>}
   <Button type="submit" disabled={busy||!sourceId||(type==='scholarships'&&kind!=='track'&&!trackId)}>{editing?'Save correction for review':'Add unverified '+kind}</Button>
   {editing&&<Button type="button" variant="secondary" onClick={clearForm}>Cancel correction</Button>}
  </form>
  {data&&([['track',data.tracks],['rule',data.rules],['cycle',data.cycles]] as const).map(([k,rows])=>rows.length>0&&<div key={k}><h5>{k} reviews · {rows.length}</h5>{rows.map(fact=><FactReview key={fact.id+':'+fact.factHash+':'+String(fact.snapshotSha256)} kind={k} fact={fact} base={base} onSaved={reviewed} onEdit={()=>edit(k,fact)}/>)}</div>)}
 </section>;
}
