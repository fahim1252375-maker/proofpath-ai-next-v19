import { useEffect,useState } from 'react';
import { Link,useSearchParams } from 'react-router-dom';
import { ArrowLeft,ArrowRight,ArrowUpRight,Award,ExternalLink,GitCompareArrows,Search,ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { sourceListedDiscoveryHref } from '../lib/sourceListedDiscovery';
import { SaveSearchButton } from './SaveSearchButton';
import { CatalogueViewTabs, type CatalogueView, useAcademicChoices } from './CatalogueExplorerPages';
import { SourceListedCatalogueSection } from './SourceListedCatalogueSection';
import { Button,Card,Eyebrow,StatePanel } from './ui';
import './catalogue-explorer.css';

type Scholarship={id:string;title:string;organization:string;country_code:string|null;degree_level:string;subject:string|null;summary:string;funding_coverage:string|null;award_amount:string|null;award_currency:string|null;deadline:string|null;application_url:string|null;verification_status:string;cycle_status:string};
const pageSize=12;
const statusText=(status:string)=>status==='expired'?'Expired · deadline passed':status==='deadline_not_stated'?'Deadline not stated':'Deadline not passed · opening not confirmed';
const verificationText=(value:string)=>value==='officially_verified'?'Officially verified':value==='official_source_not_recent'?'Official source · refresh needed':value==='secondary_source'?'Secondary source':'Unverified';

export function ScholarshipExplorerPage(){
 const [params,setParams]=useSearchParams();
 const {selection,toggle,notice:selectionNotice}=useAcademicChoices();
 const [q,setQ]=useState(params.get('q')||'');
 const [country,setCountry]=useState(params.get('country')||'');
 const [degree,setDegree]=useState('');
 const [subject,setSubject]=useState('');
 const [funding,setFunding]=useState('');
 const [sort,setSort]=useState(params.get('sort')==='title'?'title':'deadline');
 const [offset,setOffset]=useState(0);
 const [rows,setRows]=useState<Scholarship[]>([]);
 const [total,setTotal]=useState(0);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const view=(['available','source-listed','verified'].includes(params.get('view')??'')?params.get('view'):'available') as CatalogueView;
 const setView=(next:CatalogueView)=>{const nextParams=new URLSearchParams(params);nextParams.set('view',next);setParams(nextParams,{replace:true})};
 const showVerified=view!=='source-listed';
 const showSourceListed=view!=='verified';
 useEffect(()=>{setOffset(0)},[q,country,degree,subject,funding,sort]);
 useEffect(()=>{
  let active=true;
  const timer=window.setTimeout(()=>{
   setLoading(true);setError('');
   const search=new URLSearchParams({q,country:country.toUpperCase().slice(0,2),degree,subject,funding,sort,limit:String(pageSize),offset:String(offset)});
   api<{scholarships:Scholarship[];total:number}>('/scholarships?'+search).then(result=>{if(active){setRows(result.scholarships);setTotal(result.total||0)}}).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Could not load scholarships.')}).finally(()=>{if(active)setLoading(false)});
  },180);
  return()=>{active=false;window.clearTimeout(timer)};
 },[q,country,degree,subject,funding,sort,offset]);
 const clear=()=>{setQ('');setCountry('');setDegree('');setSubject('');setFunding('');setSort('deadline');setOffset(0)};
 return <div className="page-content catalogue-explorer scholarship-page">
  <header className="explorer-hero"><div><Eyebrow>DISCOVER · SCHOLARSHIP EXPLORER</Eyebrow><h1>Funding to research.</h1><p>Explore published awards with provider details and current cycle signals. A deadline that has not passed does not confirm that applications are open.</p></div><label className="explorer-search"><Search size={18}/><input value={q} onChange={event=>setQ(event.target.value)} placeholder="Search award, provider or subject" aria-label="Search scholarships"/></label></header>
  <CatalogueViewTabs view={view} onChange={setView} verifiedCount={total}/>
  <Card className="explorer-filter-panel"><div className="explorer-filter-heading"><span><Search size={15}/> Refine awards</span>{(q||country||degree||subject||funding||sort!=='deadline')&&<button className="explorer-text-button" onClick={clear}>Clear filters</button>}</div><div className="explorer-filter-grid programme-filter-grid">
   <label className="field"><span>Destination country</span><input value={country} maxLength={2} onChange={event=>setCountry(event.target.value.toUpperCase())} placeholder="Any country"/></label>
   <label className="field"><span>Degree level</span><select value={degree} onChange={event=>setDegree(event.target.value)}><option value="">Any level</option><option>Bachelor</option><option>Master</option><option>Doctorate</option></select></label>
   <label className="field"><span>Subject</span><input value={subject} onChange={event=>setSubject(event.target.value)} placeholder="Any subject"/></label>
   <label className="field"><span>Funding coverage</span><input value={funding} onChange={event=>setFunding(event.target.value)} placeholder="Any coverage"/></label>
   <label className="field"><span>Sort</span><select value={sort} onChange={event=>setSort(event.target.value)}><option value="deadline">Earliest deadline</option><option value="title">Award name A–Z</option></select></label>
   <SaveSearchButton searchType="scholarships" filters={{q,country,degree,subject,funding,sort}}/><Link className="button button-secondary" to="/app/compare?type=scholarships">Compare selected ({selection.compareScholarships.length})</Link>
  </div></Card>
  {showVerified && (error?<StatePanel tone="error" title="Scholarship Explorer unavailable" text={error}/>:loading?<div className="explorer-card-grid" role="status" aria-busy="true" aria-label="Loading scholarships">{Array.from({length:6},(_,index)=><div className="explorer-skeleton" key={index}><i/><b/><span/><span/></div>)}</div>:rows.length?<div className="explorer-card-grid">{rows.map(item=><article className="explorer-card" key={item.id}>
   <div className="explorer-card-top"><div className="explorer-program-mark"><Award size={19}/></div><span className={'explorer-badge '+(item.cycle_status==='expired'?'expired':'')}>{statusText(item.cycle_status)}</span></div>
   <Link className="explorer-card-title" to={'/app/scholarships/'+item.id}><h2>{item.title}</h2></Link>
   <p className="explorer-location">{item.organization} · {item.country_code||'Destination not stated'}</p>
   <p className="explorer-description">{item.degree_level}{item.subject?' · '+item.subject:''} · {item.funding_coverage||'Funding details not stated'}</p>
   <div className="explorer-fact-pills"><span>{item.award_amount&&item.award_currency&&item.verification_status==='officially_verified'?item.award_amount+' '+item.award_currency:'Award amount not verified or not listed'}</span>{item.deadline&&<span>{item.deadline}</span>}</div>
   <span className={'catalog-verification '+(item.verification_status==='officially_verified'?'verified':'')}><ShieldCheck size={13}/>{verificationText(item.verification_status)}</span>
   <div className="explorer-card-actions"><Link className="button button-secondary" to={'/app/scholarships/'+item.id}>View details <ArrowUpRight size={13}/></Link><Button variant="secondary" aria-pressed={selection.compareScholarships.includes(item.id)} onClick={()=>toggle('compareScholarships',item.id)}><GitCompareArrows size={14}/>{selection.compareScholarships.includes(item.id)?'Selected to compare':'Compare award'}</Button>{item.application_url&&item.verification_status==='officially_verified'&&<a className="button button-secondary" href={item.application_url} target="_blank" rel="noreferrer">Official page <ExternalLink size={13}/></a>}</div>
  </article>)}</div>:view==='verified'?<StatePanel title={q||country||degree||subject||funding?'No matching evidence-reviewed scholarships':'No evidence-reviewed scholarships published'} text="Source-listed identities remain in their separate view and do not count as verified scholarship records." action={<Link className="inline-link" to="/app/scholarship-matches">Open verified scholarship matching <ArrowUpRight size={13}/></Link>}/>:null)}
  {showSourceListed&&<SourceListedCatalogueSection type="scholarship" query={q || subject} country={country} degree={degree} subject={subject} title="Potential scholarship listings" description="Browse source-listed award identities separately from verified matches. These listings are not eligibility assessed; confirm terms with the official provider."/>}
  {showVerified&&!loading&&!error&&<nav className="explorer-pager" aria-label="Scholarship pages"><span>{total?String(offset+1)+'–'+String(Math.min(offset+rows.length,total))+' of '+total:'0 awards'}</span><div><Button variant="secondary" disabled={offset===0} onClick={()=>setOffset(Math.max(0,offset-pageSize))}><ArrowLeft size={14}/> Previous</Button><span aria-live="polite">Page {Math.floor(offset/pageSize)+1} of {Math.max(1,Math.ceil(total/pageSize))}</span><Button variant="secondary" disabled={offset+rows.length>=total} onClick={()=>setOffset(offset+pageSize)}>Next <ArrowRight size={14}/></Button></div></nav>}
 </div>;
}
