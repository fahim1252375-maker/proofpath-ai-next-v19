import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, Building2, Check, GitCompareArrows, GraduationCap, Search, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { useAuth } from '../auth';
import { api } from '../lib/api';
import { clearAcademicIds, readAcademicSelection, toggleAcademicId, type AcademicSelection, type AcademicSelectionField } from '../lib/academicSelection';
import { sourceListedDiscoveryHref } from '../lib/sourceListedDiscovery';
import { SourceListedCatalogueSection } from './SourceListedCatalogueSection';
import { SaveSearchButton } from './SaveSearchButton';
import { Button, Card, Eyebrow, StatePanel } from './ui';
import './catalogue-explorer.css';

type University = { id: string; official_name: string; country_code: string; city: string | null; region: string | null; institution_type: string | null; website_url: string | null; description: string; verification_status: string; program_count: number };
type Program = { id: string; university_id: string; university_name: string; country_code: string; city: string | null; official_title: string; degree_level: string; subject: string; duration_months: number | null; tuition_amount: string | null; tuition_currency: string | null; tuition_period: string | null; teaching_language: string | null; entry_year: number | null; verification_status: string };
type PageResult<T> = { total: number; limit: number; offset: number; universities?: T[]; programs?: T[] };
const pageSize = 12;
const emptySelection = (): AcademicSelection => ({ savedUniversities: [], savedPrograms: [], compareUniversities: [], comparePrograms: [], compareScholarships: [], previewCompareUniversities: [], previewComparePrograms: [], previewCompareScholarships: [] });

export function useAcademicChoices() {
  const { user } = useAuth();
  const [selection, setSelection] = useState<AcademicSelection>(emptySelection);
  const [notice, setNotice] = useState('');
  const mutationVersion = useRef(0);
  useEffect(() => {
    if (typeof window === 'undefined' || !user?.id) {
      setSelection(emptySelection());
      return;
    }
    const cached = readAcademicSelection(user.id, window.localStorage);
    setSelection(cached);
    let active = true;
    const versionAtLoad = mutationVersion.current;
    void Promise.all([
      api<{ universities: string[]; programs: string[] }>('/education/shortlist'),
      api<{ universities: Array<{ id: string }>; programs: Array<{ id: string }>; scholarships: Array<{ id: string }> }>('/education/comparison'),
    ]).then(([shortlist, comparison]) => {
      if (!active || mutationVersion.current !== versionAtLoad) return;
      setSelection((current) => ({
        ...current,
        savedUniversities: shortlist.universities,
        savedPrograms: shortlist.programs,
        compareUniversities: comparison.universities.map((item) => item.id),
        comparePrograms: comparison.programs.map((item) => item.id),
        compareScholarships: comparison.scholarships.map((item) => item.id),
      }));
    }).catch(() => {
      if (active) setNotice('Your saved selections could not sync with the account service. Retry before relying on this list.');
    });
    return () => { active = false; };
  }, [user?.id]);
  const toggle = useCallback(async (field: AcademicSelectionField, id: string) => {
    if (!user?.id || typeof window === 'undefined') return;
    const localOnly = field.startsWith('previewCompare');
    const current = selection[field];
    const present = current.includes(id);
    if (!present && (field.startsWith('compare') || localOnly) && current.length >= 4) {
      setNotice('Compare up to four published records at a time.');
      return;
    }
    if (localOnly) {
      const result = toggleAcademicId(user.id, field, id, window.localStorage);
      setSelection(result.selection);
      setNotice(result.limitReached ? 'Compare up to four records at a time.' : result.added ? 'Added to this browser-only preview comparison.' : 'Removed from this browser-only preview comparison.');
      return;
    }
    const next = present ? current.filter((item) => item !== id) : [...current, id];
    setNotice('');
    mutationVersion.current += 1;
    const method = present ? 'DELETE' : 'PUT';
    const route = field === 'savedUniversities' ? `/education/universities/${id}/shortlist`
      : field === 'savedPrograms' ? `/education/programs/${id}/shortlist`
      : field === 'compareUniversities' ? `/education/comparison/university/${id}`
      : field === 'comparePrograms' ? `/education/comparison/program/${id}`
      : `/education/comparison/scholarship/${id}`;
    try {
      await api(route, { method, ...(method === 'PUT' ? { body: '{}' } : {}) });
      setSelection((value) => ({ ...value, [field]: next }));
      setNotice(present ? 'Removed from your private account list.' : field.startsWith('saved') ? 'Saved to your private account.' : 'Added to your private comparison.');
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : 'Your selection could not be saved. Please retry.');
    }
  }, [user?.id, selection]);
  const clear = useCallback(async (field: AcademicSelectionField) => {
    if (!user?.id || typeof window === 'undefined') return;
    if (field.startsWith('previewCompare')) {
      setSelection(clearAcademicIds(user.id, field, window.localStorage));
      return;
    }
    const type = field === 'compareUniversities' ? 'university' : field === 'comparePrograms' ? 'program' : 'scholarship';
    mutationVersion.current += 1;
    try {
      await api(`/education/comparison/${type}`, { method: 'DELETE' });
      setSelection((value) => ({ ...value, [field]: [] }));
      setNotice('Private comparison cleared.');
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : 'The comparison could not be cleared. Please retry.');
    }
  }, [user?.id, selection]);
  return { selection, notice, toggle, clear };
}

function initials(name: string) { return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'U'; }
function PageHero({ eyebrow, title, description, query, setQuery, placeholder }: { eyebrow: string; title: string; description: string; query: string; setQuery: (value: string) => void; placeholder: string }) {
  return <header className="explorer-hero"><div><Eyebrow>{eyebrow}</Eyebrow><h1>{title}</h1><p>{description}</p></div><label className="explorer-search"><Search size={18}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={placeholder} aria-label={placeholder}/><kbd>SEARCH</kbd></label></header>;
}
export type CatalogueView = 'available' | 'source-listed' | 'verified';
export function CatalogueViewTabs({ view, onChange, verifiedCount }: { view: CatalogueView; onChange: (value: CatalogueView) => void; verifiedCount: number }) {
  return <nav className="catalogue-view-tabs" aria-label="Catalogue evidence views">
    <button type="button" aria-pressed={view === 'available'} className={view === 'available' ? 'active' : ''} onClick={() => onChange('available')}>All available listings</button>
    <button type="button" aria-pressed={view === 'source-listed'} className={view === 'source-listed' ? 'active' : ''} onClick={() => onChange('source-listed')}>Source-listed</button>
    <button type="button" aria-pressed={view === 'verified'} className={view === 'verified' ? 'active' : ''} onClick={() => onChange('verified')}>Evidence-reviewed <span>{verifiedCount} verified</span></button>
  </nav>;
}
function Pager({ total, offset, onPage }: { total: number; offset: number; onPage: (offset: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize)); const current = Math.floor(offset / pageSize) + 1;
  return <nav className="explorer-pager" aria-label="Catalogue pages"><span>{total ? `${offset + 1}–${Math.min(offset + pageSize, total)} of ${total}` : '0 records'}</span><div><Button variant="secondary" disabled={current <= 1} onClick={() => onPage(Math.max(0, offset - pageSize))}><ArrowLeft size={14}/> Previous</Button><span aria-live="polite">Page {current} of {pages}</span><Button variant="secondary" disabled={current >= pages} onClick={() => onPage(offset + pageSize)}>Next <ArrowRight size={14}/></Button></div></nav>;
}
function SelectionBar({ count, type, clear }: { count: number; type: 'universities' | 'programs'; clear: () => void }) {
  if (!count) return null;
  return <aside className="academic-selection-bar" aria-label="Academic comparison selection"><div><GitCompareArrows size={17}/><b>{count} selected for comparison</b><span>Maximum four</span></div><div><button className="explorer-text-button" onClick={clear}>Clear</button><Link className="button button-primary" to={`/app/compare?type=${type}`}>Compare now <ArrowUpRight size={14}/></Link></div></aside>;
}
function ChoiceButtons({ itemId, saved, compared, onSave, onCompare }: { itemId: string; saved: boolean; compared: boolean; onSave: () => void; onCompare: () => void }) {
  return <div className="explorer-card-actions"><Button variant="secondary" onClick={onSave} aria-pressed={saved}><Bookmark size={14} fill={saved ? 'currentColor' : 'none'}/>{saved ? 'Saved' : 'Save'}</Button><Button variant={compared ? 'primary' : 'secondary'} onClick={onCompare} aria-pressed={compared}><GitCompareArrows size={14}/>{compared ? 'In compare' : 'Compare'}</Button><span className="sr-only">Record {itemId}</span></div>;
}
function useDebounced(value: string, delay = 220) { const [result, setResult] = useState(value); useEffect(() => { const timer = window.setTimeout(() => setResult(value), delay); return () => window.clearTimeout(timer); }, [value, delay]); return result; }

export function UniversityExplorerPage() {
  const [params, setParams] = useSearchParams(); const [queryText, setQueryText] = useState(params.get('q') ?? ''); const query = useDebounced(queryText);
  const [country, setCountry] = useState(params.get('country') ?? ''); const [city, setCity] = useState(''); const [type, setType] = useState(''); const [degree, setDegree] = useState(''); const [sort, setSort] = useState('name'); const [offset, setOffset] = useState(0);
  const [items, setItems] = useState<University[]>([]); const [total, setTotal] = useState(0); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const { selection, notice, toggle, clear } = useAcademicChoices(); const savedOnly = params.get('saved') === 'true';
  const view = (['available','source-listed','verified'].includes(params.get('view') ?? '') ? params.get('view') : 'available') as CatalogueView;
  const setView = (next: CatalogueView) => { const nextParams = new URLSearchParams(params); nextParams.set('view', next); setParams(nextParams, { replace: true }); };
  const filterKey = [query, country, city, type, degree, sort, offset, savedOnly].join('|');
  useEffect(() => { setOffset(0); }, [query, country, city, type, degree, sort, savedOnly]);
  useEffect(() => { let active = true; if (savedOnly && selection.savedUniversities.length === 0) { setItems([]);setTotal(0);setLoading(false);return () => { active = false; }; } const timer = window.setTimeout(() => {
    setLoading(true); setError(''); const p = new URLSearchParams({ q: query, country: country.trim().toUpperCase().slice(0, 2), city, type, degree, sort, limit: String(pageSize), offset: String(offset) }); if(savedOnly)p.set('ids',selection.savedUniversities.join(','));
    api<PageResult<University>>(`/education/universities?${p}`).then((result) => { if (active) { const rows = result.universities ?? []; setItems(rows); setTotal(result.total ?? rows.length); } }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'The university directory is unavailable.'); }).finally(() => { if (active) setLoading(false); });
  }, 80); return () => { active = false; window.clearTimeout(timer); }; }, [filterKey, selection.savedUniversities.join(',')]);
  const filtersActive = Boolean(queryText || country || city || type || degree || sort !== 'name');
  const showVerified = savedOnly || view !== 'source-listed';
  const showSourceListed = !savedOnly && view !== 'verified';
  const reset = () => { setQueryText(''); setCountry(''); setCity(''); setType(''); setDegree(''); setSort('name'); setOffset(0); };
  return <div className="page-content catalogue-explorer"><PageHero eyebrow="DISCOVER · UNIVERSITY EXPLORER" title="Find a university that fits your next chapter." description="Explore source-reviewed institution records. Catalogue entries remain published only after their evidence passes review." query={queryText} setQuery={setQueryText} placeholder="Search universities, cities or countries"/>
    {!savedOnly && <CatalogueViewTabs view={view} onChange={setView} verifiedCount={total}/>}
    <Card className="explorer-filter-panel"><div className="explorer-filter-heading"><span><SlidersHorizontal size={15}/> Refine your search</span>{filtersActive && <button className="explorer-text-button" onClick={reset}>Clear filters</button>}</div><div className="explorer-filter-grid"><label className="field"><span>Country code</span><input value={country} maxLength={2} onChange={(event) => setCountry(event.target.value.toUpperCase())} placeholder="e.g. FI"/></label><label className="field"><span>City</span><input value={city} onChange={(event) => setCity(event.target.value)} placeholder="Any city"/></label><label className="field"><span>Institution type</span><input value={type} onChange={(event) => setType(event.target.value)} placeholder="Any type"/></label><label className="field"><span>Programme availability</span><select value={degree} onChange={(event) => setDegree(event.target.value)}><option value="">Any degree level</option><option>Bachelor</option><option>Master</option><option>Doctorate</option></select></label><label className="field"><span>Sort by</span><select value={sort} onChange={(event) => setSort(event.target.value)}><option value="name">Name A–Z</option><option value="programs">Most published programmes</option></select></label><SaveSearchButton searchType="universities" filters={{ q: queryText, country, city, type, degree, sort }}/></div>
      <label className="explorer-saved-filter"><input type="checkbox" checked={savedOnly} onChange={(event) => { const next = new URLSearchParams(params); event.target.checked ? next.set('saved', 'true') : next.delete('saved'); setParams(next,{replace:true}); }}/> Show saved universities only <span>{selection.savedUniversities.length} saved</span></label>
    </Card>
    {showVerified && notice && <p className="inline-notice" role="status">{notice}</p>}{showVerified && (error ? <StatePanel tone="error" title="University Explorer unavailable" text={error}/> : loading ? <div className="explorer-card-grid" role="status" aria-busy="true" aria-label="Loading universities">{Array.from({ length: 6 }, (_, index) => <div className="explorer-skeleton" key={index}><i/><b/><span/><span/></div>)}</div> : items.length ? <div className="explorer-card-grid">{items.map((university) => <article className="explorer-card" key={university.id}><div className="explorer-card-top"><div className="explorer-initials" aria-hidden="true">{initials(university.official_name)}</div><span className="explorer-badge"><Check size={12}/> Evidence-reviewed</span></div><Link className="explorer-card-title" to={`/app/universities/${university.id}`}><h2>{university.official_name}</h2></Link><p className="explorer-location">{[university.city, university.country_code].filter(Boolean).join(' · ') || 'Location not stated'}</p><p className="explorer-description">{university.institution_type || 'Institution type not stated'}{university.region ? ` · ${university.region}` : ''}</p><div className="explorer-card-meta"><span><GraduationCap size={14}/>{university.program_count} published programmes</span>{university.website_url && <a href={university.website_url} target="_blank" rel="noreferrer">Official site <ArrowUpRight size={12}/></a>}</div><ChoiceButtons itemId={university.id} saved={selection.savedUniversities.includes(university.id)} compared={selection.compareUniversities.includes(university.id)} onSave={() => toggle('savedUniversities', university.id)} onCompare={() => toggle('compareUniversities', university.id)}/></article>)}</div> : (view === 'verified' || savedOnly) && <StatePanel title={savedOnly ? 'No saved universities yet' : filtersActive ? 'No matching evidence-reviewed universities' : 'No evidence-reviewed universities published'} text={savedOnly ? 'Save a published university to keep it in your private account.' : 'Source-listed identities remain in their separate view and do not count as verified universities.'} action={savedOnly ? <Link className="inline-link" to="/app/universities">Browse the directory <ArrowUpRight size={13}/></Link> : undefined}/>)}
    {showSourceListed && <SourceListedCatalogueSection type="university" query={queryText} country={country}/ >}
    {showVerified && !loading && !error && !savedOnly && <Pager total={total} offset={offset} onPage={setOffset}/>}<SelectionBar count={selection.compareUniversities.length} type="universities" clear={() => clear('compareUniversities')}/>
  </div>;
}

/** Route entry that keeps the Verified Catalogue as the canonical destination
 * when populated, but makes the separately labelled source-listed index the
 * default discovery view when there are no published university records. */
export function UniversityCatalogueEntryPage() {
  return <UniversityExplorerPage/>;
}

export function ProgrammeExplorerPage() {
  const [params, setParams] = useSearchParams(); const [queryText, setQueryText] = useState(params.get('q') ?? ''); const query = useDebounced(queryText);
  const [country, setCountry] = useState(params.get('country') ?? ''); const [subject, setSubject] = useState(''); const [degree, setDegree] = useState(''); const [language, setLanguage] = useState(''); const [universityId, setUniversityId] = useState(''); const [minDuration, setMinDuration] = useState(''); const [maxDuration, setMaxDuration] = useState(''); const [currency, setCurrency] = useState(''); const [minTuition, setMinTuition] = useState(''); const [maxTuition, setMaxTuition] = useState(''); const [sort, setSort] = useState('title'); const [offset, setOffset] = useState(0);
  const [items, setItems] = useState<Program[]>([]); const [total, setTotal] = useState(0); const [universities, setUniversities] = useState<University[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const { selection, notice, toggle, clear } = useAcademicChoices(); const savedOnly = params.get('saved') === 'true';
  const view = (['available','source-listed','verified'].includes(params.get('view') ?? '') ? params.get('view') : 'available') as CatalogueView;
  const setView = (next: CatalogueView) => { const nextParams = new URLSearchParams(params); nextParams.set('view', next); setParams(nextParams, { replace: true }); };
  useEffect(() => { let active = true; api<PageResult<University>>('/education/universities?limit=50&sort=name').then((data) => { if (active) setUniversities(data.universities ?? []); }).catch(() => undefined); return () => { active = false; }; }, []);
  const filterKey = [query,country,subject,degree,language,universityId,minDuration,maxDuration,currency,minTuition,maxTuition,sort,offset,savedOnly].join('|');
  useEffect(() => { setOffset(0); }, [query,country,subject,degree,language,universityId,minDuration,maxDuration,currency,minTuition,maxTuition,sort,savedOnly]);
  useEffect(() => { let active = true; if (savedOnly && selection.savedPrograms.length === 0) { setItems([]);setTotal(0);setLoading(false);return () => { active = false; }; } const timer = window.setTimeout(() => {
    setLoading(true); setError(''); const p = new URLSearchParams({ q: query, country: country.trim().toUpperCase().slice(0, 2), subject, degree, language, universityId, minDuration, maxDuration, currency: currency.trim().toUpperCase().slice(0, 3), minTuition, maxTuition, sort, limit: String(pageSize), offset: String(offset) });if(savedOnly)p.set('ids',selection.savedPrograms.join(','));
    api<PageResult<Program>>(`/education/programs?${p}`).then((result) => { if (active) { const rows = result.programs ?? []; setItems(rows); setTotal(result.total ?? rows.length); } }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'The programme directory is unavailable.'); }).finally(() => { if (active) setLoading(false); });
  }, 80); return () => { active = false; window.clearTimeout(timer); }; }, [filterKey,selection.savedPrograms.join(',')]);
  const filtersActive = Boolean(queryText||country||subject||degree||language||universityId||minDuration||maxDuration||currency||minTuition||maxTuition||sort!=='title');
  const showVerified = savedOnly || view !== 'source-listed';
  const showSourceListed = !savedOnly && view !== 'verified';
  const reset = () => { setQueryText('');setCountry('');setSubject('');setDegree('');setLanguage('');setUniversityId('');setMinDuration('');setMaxDuration('');setCurrency('');setMinTuition('');setMaxTuition('');setSort('title');setOffset(0); };
  return <div className="page-content catalogue-explorer"><PageHero eyebrow="DISCOVER · PROGRAMME EXPLORER" title="Compare the details behind every study path." description="Browse published programmes and their linked universities. Duration, tuition and language appear only when the reviewed record contains them." query={queryText} setQuery={setQueryText} placeholder="Search programme, subject or university"/>
    {!savedOnly && <CatalogueViewTabs view={view} onChange={setView} verifiedCount={total}/>}
    <Card className="explorer-filter-panel"><div className="explorer-filter-heading"><span><SlidersHorizontal size={15}/> Programme filters</span>{filtersActive && <button className="explorer-text-button" onClick={reset}>Clear filters</button>}</div><div className="explorer-filter-grid programme-filter-grid"><label className="field"><span>University</span><select value={universityId} onChange={(event) => setUniversityId(event.target.value)}><option value="">Any university</option>{universities.map((item) => <option key={item.id} value={item.id}>{item.official_name}</option>)}</select></label><label className="field"><span>Country code</span><input value={country} maxLength={2} onChange={(event) => setCountry(event.target.value.toUpperCase())} placeholder="e.g. JP"/></label><label className="field"><span>Degree level</span><select value={degree} onChange={(event) => setDegree(event.target.value)}><option value="">Any degree</option><option>Bachelor</option><option>Master</option><option>Doctorate</option><option>Associate</option><option>Certificate</option></select></label><label className="field"><span>Subject</span><input value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="Any subject"/></label><label className="field"><span>Teaching language</span><input value={language} onChange={(event) => setLanguage(event.target.value)} placeholder="Any language"/></label><label className="field"><span>Minimum duration (months)</span><input type="number" min="0" max="120" value={minDuration} onChange={(event) => setMinDuration(event.target.value)} placeholder="—"/></label><label className="field"><span>Maximum duration (months)</span><input type="number" min="0" max="120" value={maxDuration} onChange={(event) => setMaxDuration(event.target.value)} placeholder="—"/></label><label className="field"><span>Tuition currency</span><input value={currency} maxLength={3} onChange={(event) => setCurrency(event.target.value.toUpperCase())} placeholder="e.g. EUR"/></label><label className="field"><span>Minimum annual/programme tuition</span><input type="number" min="0" value={minTuition} onChange={(event) => setMinTuition(event.target.value)} placeholder="—"/></label><label className="field"><span>Maximum annual/programme tuition</span><input type="number" min="0" value={maxTuition} onChange={(event) => setMaxTuition(event.target.value)} placeholder="—"/></label><label className="field"><span>Sort</span><select value={sort} onChange={(event) => setSort(event.target.value)}><option value="title">Title A–Z</option><option value="duration">Shortest duration</option><option value="tuition" disabled={!currency}>Lowest tuition in selected currency</option></select></label><SaveSearchButton searchType="programs" filters={{ q: queryText, country, subject, degree, language, universityId, minDuration, maxDuration, currency, minTuition, maxTuition, sort }}/></div><label className="explorer-saved-filter"><input type="checkbox" checked={savedOnly} onChange={(event) => { const next = new URLSearchParams(params); event.target.checked ? next.set('saved','true') : next.delete('saved'); setParams(next,{replace:true}); }}/> Show saved programmes only <span>{selection.savedPrograms.length} saved</span></label>{(minTuition||maxTuition)&&!currency&&<p className="explorer-filter-note" role="status">Choose a currency before comparing tuition. Tuition filters include officially verified fee values only.</p>}</Card>
    {showVerified && notice && <p className="inline-notice" role="status">{notice}</p>}{showVerified && (error ? <StatePanel tone="error" title="Programme Explorer unavailable" text={error}/> : loading ? <div className="explorer-card-grid" role="status" aria-busy="true" aria-label="Loading programmes">{Array.from({length:6},(_,index)=><div className="explorer-skeleton" key={index}><i/><b/><span/><span/></div>)}</div> : items.length ? <div className="explorer-card-grid">{items.map((program)=><article className="explorer-card" key={program.id}><div className="explorer-card-top"><div className="explorer-program-mark"><Building2 size={18}/></div><span className="explorer-badge">Evidence-reviewed</span></div><Link className="explorer-card-title" to={`/app/programs/${program.id}`}><h2>{program.official_title}</h2></Link><Link className="explorer-parent-link" to={`/app/universities/${program.university_id}`}>{program.university_name} <ArrowUpRight size={12}/></Link><p className="explorer-location">{program.subject || 'Subject not stated'} · {program.country_code || 'Country not specified'} <small>from linked university</small></p><div className="explorer-fact-pills">{program.duration_months ? <span>{program.duration_months} months</span> : <span>Duration not stated</span>}{program.tuition_amount && program.tuition_currency && program.verification_status==='officially_verified' ? <span>{program.tuition_amount} {program.tuition_currency}{program.tuition_period ? ` / ${program.tuition_period}` : ''}</span> : <span>Tuition not officially verified or not listed</span>}{program.teaching_language && <span>{program.teaching_language}</span>}</div><ChoiceButtons itemId={program.id} saved={selection.savedPrograms.includes(program.id)} compared={selection.comparePrograms.includes(program.id)} onSave={()=>toggle('savedPrograms',program.id)} onCompare={()=>toggle('comparePrograms',program.id)}/></article>)}</div> : (view === 'verified' || savedOnly) && <StatePanel title={savedOnly?'No saved programmes yet':filtersActive?'No matching evidence-reviewed programmes':'No evidence-reviewed programmes published'} text={savedOnly?'Save a published programme to keep it in your private account.':'Source-listed programme identities remain separate from the evidence-reviewed catalogue.'} action={savedOnly?<Link className="inline-link" to="/app/programs">Browse programmes <ArrowUpRight size={13}/></Link>:undefined}/>)}
    {showSourceListed && <SourceListedCatalogueSection type="programme" query={queryText || subject} country={country} degree={degree} subject={subject}/>}
    {showVerified && !loading && !error && !savedOnly && <Pager total={total} offset={offset} onPage={setOffset}/>}<SelectionBar count={selection.comparePrograms.length} type="programs" clear={()=>clear('comparePrograms')}/>
  </div>;
}

type UniversityDetail = { university: University & { verification_status: string }; programs: Array<{ id:string;official_title:string;degree_level:string;verification_status:string }> };
type ProgramDetail = { program: Program & { application_url:string|null }; requirements:Array<{label:string;value_text:string|null;value_number:string|null;unit:string|null;verification_status:string}>;applicationPortals:Array<{label:string;url:string;verification_status:string}> };
type ScholarshipDetail = { scholarship:{id:string;title:string;organization:string;country_code:string|null;degree_level:string;subject:string|null;summary:string;funding_coverage:string|null;award_amount:string|null;award_currency:string|null;duration_months:number|null;deadline:string|null;application_url:string|null;entry_year:number|null;verification_status:string;cycle_status:string}; requirements:Array<{label:string;value_text:string|null;value_number:string|null;unit:string|null;entry_year:number|null;verification_status:string;source_title:string;source_url:string}>; sources:Array<{title:string;url:string;source_type:string;freshness_status:string;checked_at:string|null}>; evidence:Array<{field_name:string;field_value:string;verification_status:string;source_type:string;source_freshness_status:string;source_title:string;source_url:string;checked_at:string|null}> };
type AcademicColumn = { id:string;title:string;href:string;rows:Record<string,string> };
export function AcademicComparisonPanel({ kind }: { kind:'universities'|'programs'|'scholarships' }) {
  const { selection, clear, toggle } = useAcademicChoices(); const field = kind==='universities'?'compareUniversities':kind==='programs'?'comparePrograms':'compareScholarships'; const ids=selection[field];
  const [columns,setColumns]=useState<AcademicColumn[]>([]);const [loading,setLoading]=useState(false);const [error,setError]=useState('');
  useEffect(()=>{let active=true;if(!ids.length){setColumns([]);setError('');setLoading(false);return()=>{active=false;};}setLoading(true);setError('');const requests:Promise<AcademicColumn>[]=ids.map(async(id)=>{
    if(kind==='universities'){
      const data=await api<UniversityDetail>(`/education/universities/${id}`);const u=data.university;const degrees=[...new Set(data.programs.map(item=>item.degree_level).filter(Boolean))].sort().join(', ');
      return {id,title:u.official_name,href:`/app/universities/${id}`,rows:{Country:u.country_code||'Not listed',City:u.city||'Not listed','Institution type':u.institution_type||'Not listed','Published programmes':String(data.programs.length),'Degree options':degrees||'Not listed','Official website':u.website_url||'Not listed','Tuition':'Programme-specific; open each programme','Admission':'See linked programme requirements; no institution-wide summary is recorded.'}} as AcademicColumn;
    }
    if(kind==='scholarships'){
      const data=await api<ScholarshipDetail>(`/scholarships/${encodeURIComponent(id)}`);const s=data.scholarship;
      const verified=(fieldName:string,value:string|number|null)=>data.evidence.some(item=>item.field_name===fieldName&&item.verification_status==='officially_verified'&&item.source_type==='official'&&item.source_freshness_status==='officially_verified')&&value!==null&&String(value).trim()?String(value):'Not officially verified or not listed';
      const requirements=data.requirements.map(item=>`${item.label}: ${item.value_text||[item.value_number,item.unit].filter(Boolean).join(' ')||'not specified'} (${item.verification_status.replaceAll('_',' ')}) · ${item.source_title}`).join('; ');
      const officialSources=data.sources.filter(item=>item.source_type==='official').map(item=>`${item.title} · ${item.freshness_status.replaceAll('_',' ')}${item.checked_at?` · checked ${item.checked_at.slice(0,10)}`:''}`).join('; ')||'No official sources listed';
      const award=verified('award_amount',s.award_amount);const currency=verified('award_currency',s.award_currency);const duration=verified('duration_months',s.duration_months);
      return {id,title:s.title,href:`/app/scholarships/${id}`,rows:{Provider:verified('organization',s.organization),Country:verified('country_code',s.country_code),Degree:verified('degree_level',s.degree_level),Subject:verified('subject',s.subject), 'Funding coverage':verified('funding_coverage',s.funding_coverage),'Award amount':award==='Not officially verified or not listed'||currency==='Not officially verified or not listed'?award:`${award} ${currency}`,Duration:duration==='Not officially verified or not listed'?duration:`${duration} months`,Deadline:verified('deadline',s.deadline),'Cycle status':s.cycle_status.replaceAll('_',' '),'Application URL':verified('application_url',s.application_url),Requirements:requirements||'No requirements recorded','Official sources':officialSources}} as AcademicColumn;
    }
    const data=await api<ProgramDetail>(`/education/programs/${id}`);const p=data.program;const tuition=p.verification_status==='officially_verified'&&p.tuition_amount&&p.tuition_currency?`${p.tuition_amount} ${p.tuition_currency}${p.tuition_period?` / ${p.tuition_period}`:''}`:'Not officially verified or not listed';const requirements=data.requirements.map(item=>`${item.label}: ${item.value_text||[item.value_number,item.unit].filter(Boolean).join(' ')||'not specified'} (${item.verification_status.replaceAll('_',' ')})`).join('; ');
    const application=data.applicationPortals.find(item=>item.verification_status==='officially_verified')?.url||(p.verification_status==='officially_verified'?p.application_url:null);
    return {id,title:p.official_title,href:`/app/programs/${id}`,rows:{University:p.university_name||'Not listed',Country:p.country_code?`${p.country_code} (from linked university)`:'Not specified',Degree:p.degree_level||'Not listed',Subject:p.subject||'Not listed',Duration:p.duration_months?`${p.duration_months} months`:'Not listed',Tuition:tuition,'Teaching language':p.teaching_language||'Not listed','Admission requirements':requirements||'Not recorded','Verified application URL':application||'Not verified or not listed'}} as AcademicColumn;
  });Promise.allSettled(requests).then((results)=>{if(!active)return;const valid=results.filter((result):result is PromiseFulfilledResult<AcademicColumn>=>result.status==='fulfilled').map(result=>result.value);setColumns(valid);if(valid.length!==ids.length)setError('One or more selected records are no longer available in the published catalogue.');}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[kind,ids.join(',')]);
  const rowNames=kind==='universities'?['Country','City','Institution type','Published programmes','Degree options','Official website','Tuition','Admission']:kind==='programs'?['University','Country','Degree','Subject','Duration','Tuition','Teaching language','Admission requirements','Verified application URL']:['Provider','Country','Degree','Subject','Funding coverage','Award amount','Duration','Deadline','Cycle status','Application URL','Requirements','Official sources'];
  return <div className="academic-comparison-panel"><div className="page-heading"><div><Eyebrow>COMPARE LAB · {kind.toUpperCase()}</Eyebrow><h1>{kind==='universities'?'Compare universities.':kind==='programs'?'Compare academic programmes.':'Compare scholarships.'}</h1><p>Side-by-side facts from published catalogue records. Differences are visible; missing information stays marked as unavailable.</p></div><div className="academic-compare-tabs"><Link to="/app/compare" aria-current="page">Opportunities</Link><Link to="/app/compare?type=universities" aria-current={kind==='universities'?'page':undefined}>Universities</Link><Link to="/app/compare?type=programs" aria-current={kind==='programs'?'page':undefined}>Programmes</Link><Link to="/app/compare?type=scholarships" aria-current={kind==='scholarships'?'page':undefined}>Scholarships</Link></div></div>
    {ids.length>0&&<div className="compare-selection-controls"><span>{ids.length} of 4 selected</span><Button variant="secondary" onClick={()=>clear(field)}>Clear comparison</Button>{kind==='universities'?<Link className="button button-primary" to="/app/universities">Add universities</Link>:kind==='programs'?<Link className="button button-primary" to="/app/programs">Add programmes</Link>:<Link className="button button-primary" to="/app/scholarships">Add scholarships</Link>}</div>}
    {error&&<p className="inline-notice" role="status">{error}</p>}{loading?<StatePanel tone="loading" title="Loading comparison" text="Fetching the selected published records…"/>:ids.length===0?<StatePanel title="No records selected" text={`Choose up to four published ${kind==='universities'?'universities':kind==='programs'?'programmes':'scholarships'} from Explorer. Your private comparison is saved to your account and visible only to you.`} action={<Link className="button button-primary" to={kind==='universities'?'/app/universities':kind==='programs'?'/app/programs':'/app/scholarships'}>Explore {kind==='universities'?'universities':kind==='programs'?'programmes':'scholarships'} <ArrowUpRight size={14}/></Link>}/>:columns.length>0?<Card><div className="academic-compare-scroll"><table className="academic-compare-table"><thead><tr><th scope="col">Details</th>{columns.map((column)=><th scope="col" key={column.id}><div className="academic-compare-title"><Link to={column.href}>{column.title}</Link><button className="compare-remove" aria-label={`Remove ${column.title} from comparison`} onClick={()=>toggle(field,column.id)}><span aria-hidden="true">×</span></button></div></th>)}</tr></thead><tbody>{rowNames.map((label)=><tr key={label}><th scope="row">{label}</th>{columns.map((column)=><td key={column.id}>{column.rows[label]||'Not listed'}</td>)}</tr>)}</tbody></table></div><p className="academic-compare-note">This is a planning aid, not a recommendation or ranking. Tuition is shown only when the programme record is officially verified. Confirm current details with the linked official source.</p></Card>:null}
  </div>;
}

export function AcademicDashboardGuidance(){
  const {selection}=useAcademicChoices();
  return <Card className="academic-dashboard-card"><div className="card-heading"><div><Eyebrow>DISCOVER · YOUR SHORTLIST</Eyebrow><h2>Plan your next steps</h2></div><GraduationCap size={19}/></div><div className="academic-dashboard-links"><Link to="/app/universities"><Building2 size={16}/><span><b>University Explorer</b><small>{selection.savedUniversities.length} saved · {selection.compareUniversities.length} to compare</small></span><ArrowUpRight size={14}/></Link><Link to="/app/programs"><GraduationCap size={16}/><span><b>Programme Explorer</b><small>{selection.savedPrograms.length} saved · {selection.comparePrograms.length} to compare</small></span><ArrowUpRight size={14}/></Link><Link to="/app/scholarships"><Bookmark size={16}/><span><b>Scholarship Explorer</b><small>Published awards and cycle status</small></span><ArrowUpRight size={14}/></Link><Link to="/app/preview-catalogue"><ShieldCheck size={16}/><span><b>Candidate preview</b><small>Authorized Student testers · read-only</small></span><ArrowUpRight size={14}/></Link></div></Card>;
}
