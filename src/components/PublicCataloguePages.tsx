import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Award, BookOpen, Building2, ExternalLink, Search, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { usePageMetadata } from '../lib/seo';
import { CatalogueCorrectionPanel } from './CatalogueCorrectionPanel';
import './public-catalogue.css';

type DirectoryKind = 'universities' | 'programs' | 'scholarships';
type University = { id: string; official_name: string; country_code: string; city: string | null; region?: string | null; institution_type?: string | null; description?: string; website_url?: string | null; program_count?: number; verification_status: string };
type Program = { id: string; official_title: string; degree_level: string; subject: string; university_id: string; university_name: string; country_code: string; city: string | null; duration_months?: number | null; tuition_amount?: string | null; tuition_currency?: string | null; tuition_period?: string | null; teaching_language?: string | null; entry_year?: number | null; application_url?: string | null; verification_status: string };
type Scholarship = { id: string; title: string; organization: string; country_code: string | null; degree_level: string; subject: string | null; summary?: string; funding_coverage?: string | null; award_amount?: string | null; award_currency?: string | null; duration_months?: number | null; deadline?: string | null; application_url?: string | null; entry_year?: number | null; verification_status: string };
type Source = { id: string; url: string; title: string; official_organization: string | null; source_type: string; freshness_status: string; checked_at: string | null; latest_review_outcome?: string | null; latest_review_at?: string | null; next_review_at?: string | null; review_snapshot_sha256?: string | null; latest_snapshot_sha256?: string | null; snapshot_captured_at?: string | null; changed_from_previous?: boolean | null };
type Evidence = { id: string; source_id: string; field_name: string; field_value: string; verification_status: string; source_title: string; source_url: string; source_organization?: string | null; source_type?: string; source_freshness_status?: string; entry_year?: number | null; checked_at?: string | null };
type Requirement = { id: string; requirement_type: string; label: string; value_text: string | null; value_number: string | null; unit: string | null; entry_year: number | null; verification_status: string; source_title?: string; source_url?: string };
type DirectoryRow = University | Program | Scholarship;
type SearchResults = { universities: University[]; programs: Program[]; scholarships: Scholarship[] };

const tabs: { kind: DirectoryKind; label: string; path: string }[] = [
  { kind: 'universities', label: 'Universities', path: '/universities' },
  { kind: 'programs', label: 'Programmes', path: '/programs' },
  { kind: 'scholarships', label: 'Scholarships', path: '/scholarships' },
];
const headings: Record<DirectoryKind, { title: string; intro: string; endpoint: string; key: keyof SearchResults }> = {
  universities: { title: 'University directory', intro: 'Browse published institutions with source context and review status. Only reviewed catalogue records appear here.', endpoint: '/education/universities', key: 'universities' },
  programs: { title: 'Academic programmes', intro: 'Search published programmes by name, subject, degree level and destination. Admission details link back to their sources.', endpoint: '/education/programs', key: 'programs' },
  scholarships: { title: 'Scholarship directory', intro: 'Explore published awards and review their recorded funding, cycle and eligibility details against official sources.', endpoint: '/scholarships', key: 'scholarships' },
};
const recordPath = (kind: DirectoryKind, id: string) => `/${kind}/${encodeURIComponent(id)}`;
const verificationLabel = (value: string) => value === 'officially_verified' ? 'Officially verified' : value === 'official_source_not_recent' ? 'Official source · needs fresh check' : value === 'secondary_source' ? 'Secondary source' : 'Unverified';
const isUniversity = (item: DirectoryRow): item is University => 'official_name' in item;
const isProgram = (item: DirectoryRow): item is Program => 'official_title' in item;
const iconFor = (kind: DirectoryKind) => kind === 'universities' ? Building2 : kind === 'programs' ? BookOpen : Award;

const PAGE_SIZE = 24;
const defaultSort = (kind?: DirectoryKind) => kind === 'scholarships' ? 'deadline' : kind === 'programs' ? 'title' : 'name';
function queryFor(q: string, country: string, city: string, type: string, degree: string, subject: string, language: string, currency: string, funding: string, applicantCountry: string, sort: string, offset: number) {
  const params = new URLSearchParams({
    q: q.trim(), country: country.trim().toUpperCase().slice(0, 2), city: city.trim(), type: type.trim(), degree, subject, language: language.trim(), currency: currency.trim().toUpperCase().slice(0, 3),
    funding: funding.trim(), applicantCountry: applicantCountry.trim().toUpperCase().slice(0, 2),
    sort, limit: String(PAGE_SIZE), offset: String(offset),
  });
  return params.toString();
}

function universityInitials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? `${words[0][0]}${words[1][0]}` : words[0]?.slice(0, 2) || 'U').toLocaleUpperCase();
}

function Verification({ value }: { value: string }) {
  return <span className="public-catalogue-verification"><ShieldCheck size={14} aria-hidden="true"/>{verificationLabel(value)}</span>;
}

function DirectoryCard({ kind, item }: { kind: DirectoryKind; item: DirectoryRow }) {
  const Icon = iconFor(kind);
  const name = isUniversity(item) ? item.official_name : isProgram(item) ? item.official_title : item.title;
  const country = item.country_code || 'Destination not stated';
  const secondary = isUniversity(item)
    ? [item.city, item.region, item.institution_type].filter(Boolean).join(' · ') || `${item.program_count ?? 0} published programmes`
    : isProgram(item)
      ? `${item.degree_level} · ${item.subject} · ${item.university_name}`
      : `${item.organization} · ${item.degree_level}${item.subject ? ` · ${item.subject}` : ''}`;
  const details = isUniversity(item)
    ? item.description || `${item.program_count ?? 0} published programmes are listed for this institution.`
    : isProgram(item)
      ? [item.duration_months ? `${item.duration_months} months` : '', item.tuition_amount ? `${item.tuition_amount} ${item.tuition_currency || ''}${item.tuition_period ? ` / ${item.tuition_period}` : ''}` : '', item.teaching_language, item.entry_year ? `Entry ${item.entry_year}` : ''].filter(Boolean).join(' · ')
      : item.funding_coverage || 'Funding coverage is not stated in this record.';
  return <Link className="public-directory-card" to={recordPath(kind, item.id)}>
    {isUniversity(item) ? <span className="public-directory-avatar" aria-hidden="true">{universityInitials(name)}</span> : <span className="public-directory-icon"><Icon size={18}/></span>}
    <span className="public-directory-meta"><span>{country}</span>{isScholarship(item) && <span>{item.deadline ? `Deadline ${item.deadline}` : 'No deadline listed'}</span>}</span>
    <strong>{name}</strong><span className="public-directory-secondary">{secondary}</span>{details && <span className="public-directory-description">{details}</span>}
    <Verification value={item.verification_status}/><span className="public-directory-open">Review record <ArrowUpRight size={14}/></span>
  </Link>;
}
function isScholarship(item: DirectoryRow): item is Scholarship { return !isUniversity(item) && !isProgram(item); }

export function PublicCataloguePage({ kind }: { kind?: DirectoryKind }) {
  const [params, setParams] = useSearchParams();
  const querySort = params.get('sort');
  const initialSort = querySort === 'tuition' && !/^[a-zA-Z]{3}$/.test(params.get('currency') || '') ? 'title' : querySort || defaultSort(kind);
  const [q, setQ] = useState(params.get('q') || '');
  const [country, setCountry] = useState(params.get('country') || '');
  const [city, setCity] = useState(params.get('city') || '');
  const [institutionType, setInstitutionType] = useState(params.get('type') || '');
  const [degree, setDegree] = useState(params.get('degree') || '');
  const [subject, setSubject] = useState(params.get('subject') || '');
  const [language, setLanguage] = useState(params.get('language') || '');
  const [currency, setCurrency] = useState(params.get('currency') || '');
  const [funding, setFunding] = useState(params.get('funding') || '');
  const [applicantCountry, setApplicantCountry] = useState(params.get('applicantCountry') || '');
  const [sort, setSort] = useState(initialSort);
  const [results, setResults] = useState<SearchResults>({ universities: [], programs: [], scholarships: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [retry, setRetry] = useState(0);
  const global = !kind;
  const searchParamsKey = params.toString();
  const page = kind ? headings[kind] : { title: 'Global opportunity search', intro: 'Search the reviewed catalogue across universities, academic programmes and scholarships. Results show published records only.', key: 'universities' as const };
  usePageMetadata(page.title, page.intro);

  useEffect(() => {
    setQ(params.get('q') || '');
    setCountry(params.get('country') || '');
    setCity(params.get('city') || '');
    setInstitutionType(params.get('type') || '');
    setDegree(params.get('degree') || '');
    setSubject(params.get('subject') || '');
    setLanguage(params.get('language') || '');
    setCurrency(params.get('currency') || '');
    setFunding(params.get('funding') || '');
    setApplicantCountry(params.get('applicantCountry') || '');
    const requestedSort = params.get('sort');
    setSort(requestedSort === 'tuition' && !/^[a-zA-Z]{3}$/.test(params.get('currency') || '') ? 'title' : requestedSort || defaultSort(kind));
    setOffset(Math.min(1_000_000, Math.max(0, Math.floor(Number(params.get('page')) || 0) * PAGE_SIZE)));
  }, [searchParamsKey, kind]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true); setError('');
      const query = queryFor(q, country, city, institutionType, degree, subject, language, currency, funding, applicantCountry, sort, offset);
      try {
        if (kind) {
          const response = await api<Record<string, DirectoryRow[]>>(`${headings[kind].endpoint}?${query}`);
          if (!active) return;
          const rows = response[headings[kind].key] ?? [];
          setResults(current => ({ ...current, [headings[kind].key]: rows }));
          setHasMore(rows.length === PAGE_SIZE);
        } else {
          const [universities, programs, scholarships] = await Promise.all([
            api<{ universities: University[] }>(`/education/universities?${query}`),
            api<{ programs: Program[] }>(`/education/programs?${query}`),
            api<{ scholarships: Scholarship[] }>(`/scholarships?${query}`),
          ]);
          if (!active) return;
          setResults(current => ({
            universities: universities.universities,
            programs: programs.programs,
            scholarships: scholarships.scholarships,
          }));
          setHasMore([universities.universities, programs.programs, scholarships.scholarships].some(rows => rows.length === PAGE_SIZE));
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'Search could not be completed. Please try again.');
      } finally { if (active) setLoading(false); }
    }, 180);
    return () => { active = false; window.clearTimeout(timer); };
  }, [kind, q, country, city, institutionType, degree, subject, language, currency, funding, applicantCountry, sort, offset, retry]);

  function updateFilters(next: { q?: string; country?: string; city?: string; type?: string; degree?: string; subject?: string; language?: string; currency?: string; funding?: string; applicantCountry?: string; sort?: string }) {
    setOffset(0);
    const nextParams = new URLSearchParams(params);
    nextParams.delete('page');
    for (const [key, value] of Object.entries(next)) value ? nextParams.set(key, value) : nextParams.delete(key);
    setParams(nextParams, { replace: true });
  }

  function changePage(nextOffset: number) {
    const nextParams = new URLSearchParams(params);
    const nextPage = Math.floor(nextOffset / PAGE_SIZE);
    if (nextPage > 0) nextParams.set('page', String(nextPage));
    else nextParams.delete('page');
    setParams(nextParams, { replace: true });
    setOffset(nextOffset);
  }

  const groups = kind ? [{ kind, label: headings[kind].title, rows: results[headings[kind].key] as DirectoryRow[] }] : tabs.map(tab => ({ kind: tab.kind, label: headings[tab.kind].title, rows: results[headings[tab.kind].key] as DirectoryRow[] }));
  return <main className="public-catalogue-page">
    <header className="public-catalogue-heading"><span className="atlas-public-eyebrow">PROOFPATH ATLAS · REVIEWED CATALOGUE</span><h1>{page.title}</h1><p>{page.intro}</p></header>
    <nav className="public-catalogue-tabs" aria-label="Catalogue sections"><Link aria-current={global ? 'page' : undefined} to="/search">Global search</Link>{tabs.map(tab => <Link key={tab.kind} aria-current={kind === tab.kind ? 'page' : undefined} to={tab.path}>{tab.label}</Link>)}</nav>
    <section className="public-catalogue-filters" aria-label="Search filters">
      <label className="public-catalogue-search"><Search size={17}/><span className="sr-only">Search reviewed records</span><input value={q} onChange={event => { setQ(event.target.value); updateFilters({ q: event.target.value }); }} placeholder={global ? 'Search university, programme or award' : `Search ${kind === 'programs' ? 'programmes' : kind}`} /></label>
      <label><span className="sr-only">Destination country code</span><input value={country} maxLength={2} onChange={event => { setCountry(event.target.value); updateFilters({ country: event.target.value }); }} placeholder="Country code" /></label>
      {kind === 'universities' && <>
        <label><span className="sr-only">City</span><input value={city} onChange={event => { setCity(event.target.value); updateFilters({ city: event.target.value }); }} placeholder="City" /></label>
        <label><span className="sr-only">Institution type</span><input value={institutionType} onChange={event => { setInstitutionType(event.target.value); updateFilters({ type: event.target.value }); }} placeholder="Institution type" /></label>
      </>}
      <label><span className="sr-only">Degree level</span><select value={degree} onChange={event => { setDegree(event.target.value); updateFilters({ degree: event.target.value }); }}><option value="">Any degree</option><option>Bachelor</option><option>Master</option><option>Doctorate</option><option value="undergraduate">Undergraduate</option><option>Associate</option><option>Certificate</option></select></label>
      {(!kind || kind !== 'universities') && <label><span className="sr-only">Subject</span><input value={subject} onChange={event => { setSubject(event.target.value); updateFilters({ subject: event.target.value }); }} placeholder="Subject" /></label>}
      {kind === 'programs' && <label><span className="sr-only">Teaching language</span><input value={language} onChange={event => { setLanguage(event.target.value); updateFilters({ language: event.target.value }); }} placeholder="Teaching language" /></label>}
      {kind === 'programs' && <label><span className="sr-only">Tuition currency</span><input value={currency} maxLength={3} onChange={event => { const next = event.target.value; setCurrency(next); if (!/^[a-zA-Z]{3}$/.test(next) && sort === 'tuition') { setSort('title'); updateFilters({ currency: next, sort: 'title' }); } else updateFilters({ currency: next }); }} placeholder="Currency (e.g. EUR)" /></label>}
      {(!kind || kind === 'scholarships') && <>
        <label><span className="sr-only">Funding details</span><input value={funding} onChange={event => { setFunding(event.target.value); updateFilters({ funding: event.target.value }); }} placeholder="Funding details (e.g. tuition)" /></label>
        <label><span className="sr-only">Applicant country code</span><input value={applicantCountry} maxLength={2} onChange={event => { setApplicantCountry(event.target.value); updateFilters({ applicantCountry: event.target.value }); }} placeholder="Applicant country code" /></label>
      </>}
      <label><span className="sr-only">Sort results</span><select value={sort} onChange={event => { setSort(event.target.value); updateFilters({ sort: event.target.value }); }}>
        {kind === 'universities' ? <><option value="name">Name A–Z</option><option value="programs">Most published programmes</option></> : kind === 'scholarships' ? <><option value="deadline">Nearest deadline</option><option value="title">Title A–Z</option></> : kind === 'programs' ? <><option value="title">Title A–Z</option><option value="duration">Shortest duration</option><option value="tuition" disabled={!/^[a-zA-Z]{3}$/.test(currency)}>Lowest tuition in selected currency</option></> : <><option value="name">Name A–Z</option><option value="deadline">Nearest scholarship deadline</option></>}
      </select></label>
    </section>
    {(!kind || kind === 'scholarships') && <p className="public-catalogue-filter-note">Funding and applicant-country filters apply to awards. Applicant country narrows results to records with a current, official country-inclusion rule. Other conditions may apply; this is not an eligibility decision.</p>}
    {error ? <section className="public-directory-state" role="alert"><h2>Catalogue search is unavailable</h2><p>{error}</p><button type="button" onClick={() => setRetry(value => value + 1)}>Try again</button></section>
      : loading ? <section className="public-directory-state" role="status" aria-busy="true"><h2>Searching reviewed records…</h2><p>Published sources and fields are loading.</p></section>
      : <div className="public-directory-results">{groups.map(group => <section className="public-directory-group" key={group.kind}>
        {global && <header><div><span className="atlas-public-eyebrow">DIRECTORY</span><h2>{group.label}</h2></div><Link to={tabs.find(tab => tab.kind === group.kind)!.path}>Open directory <ArrowUpRight size={14}/></Link></header>}
        {group.rows.length ? <div className="public-directory-grid">{group.rows.map(item => <DirectoryCard key={item.id} kind={group.kind} item={item}/>)}</div>
          : <div className="public-directory-state"><h3>{q || country || degree || subject || funding || applicantCountry ? 'No published records match these filters' : `No ${group.label.toLowerCase()} published yet`}</h3><p>Records appear after their sources pass human review. ProofPath does not add sample institutions, programmes, funding or eligibility claims.</p></div>}
      </section>)}<nav className="public-directory-pagination" aria-label="Catalogue pages"><button type="button" disabled={offset === 0 || loading} onClick={() => changePage(Math.max(0, offset - PAGE_SIZE))}>Previous</button><span aria-live="polite">Page {Math.floor(offset / PAGE_SIZE) + 1}</span><button type="button" disabled={!hasMore || loading} onClick={() => changePage(offset + PAGE_SIZE)}>Next</button></nav></div>}
  </main>;
}

function EvidenceList({ evidence }: { evidence: Evidence[] }) {
  return <section className="public-detail-section"><h2>Evidence by field</h2>{evidence.length ? <dl className="public-evidence-list">{evidence.map(item => <div key={item.id}><dt>{item.field_name.replaceAll('_', ' ')}</dt><dd>{item.field_value}{item.entry_year ? ` · Entry ${item.entry_year}` : ''}</dd><dd className="public-evidence-lineage"><small>{verificationLabel(item.verification_status)}{item.checked_at ? ` · Checked ${new Date(item.checked_at).toLocaleDateString()}` : ' · Check date not recorded'}</small><a href={item.source_url} target="_blank" rel="noreferrer">{item.source_organization || item.source_title} · {item.source_title} <ExternalLink size={13}/></a></dd></div>)}</dl> : <p>No field evidence is attached to this published record.</p>}</section>;
}
function SourceList({ sources }: { sources: Source[] }) {
  return <section className="public-detail-section public-evidence-passport"><h2>Evidence Passport · source history</h2><p className="public-passport-intro">This view reports only provenance stored with the published record. A verification label does not guarantee future accuracy; confirm current details with the source.</p>{sources.length ? <ul className="public-source-list">{sources.map(source => <li key={source.id}><a href={source.url} target="_blank" rel="noreferrer">{source.title} <ExternalLink size={13}/></a><span>{source.official_organization || (source.source_type === 'official' ? 'Official source · publisher not recorded' : 'Secondary source')} · {verificationLabel(source.freshness_status)}{source.checked_at ? ` · Access/review date ${new Date(source.checked_at).toLocaleDateString()}` : ' · Access date not recorded'}</span><span>Latest source review: {source.latest_review_outcome ? `${source.latest_review_outcome.replaceAll('_', ' ')}${source.latest_review_at ? ` · ${new Date(source.latest_review_at).toLocaleDateString()}` : ''}` : 'No source-review event recorded'}{source.next_review_at ? ` · Next review due ${new Date(source.next_review_at).toLocaleDateString()}` : ''}</span>{source.latest_snapshot_sha256 ? <span className="public-source-hash"><b>Captured source SHA-256 · {source.snapshot_captured_at ? new Date(source.snapshot_captured_at).toLocaleDateString() : 'capture date not recorded'}</b><code>{source.latest_snapshot_sha256}</code></span> : source.review_snapshot_sha256 ? <span className="public-source-hash"><b>Review evidence SHA-256</b><code>{source.review_snapshot_sha256}</code></span> : <span>Source content hash not captured in this record.</span>}{source.changed_from_previous && <span className="public-source-change">A change was detected in the latest saved source snapshot; recheck the source before relying on affected fields.</span>}</li>)}</ul> : <p>No source records are attached to this published record.</p>}<p className="public-passport-limit">Conflict status is not exposed for public records. If sources disagree, rely on the issuing institution or award provider and report the record for review.</p></section>;
}
function DetailFrame({ kind, name, subtitle, children, correction }: { kind: DirectoryKind; name: string; subtitle: string; children: ReactNode; correction?: ReactNode }) {
  const tab = tabs.find(item => item.kind === kind)!;
  usePageMetadata(name, subtitle);
  return <main className="public-catalogue-page public-record-page"><Link className="public-record-back" to={tab.path}><ArrowLeft size={15}/>{tab.label}</Link><header className="public-catalogue-heading"><span className="atlas-public-eyebrow">PUBLISHED RECORD · {tab.label.toUpperCase()}</span><h1>{name}</h1><p>{subtitle}</p></header>{children}{correction}<p className="public-record-caution">Details reflect this reviewed record and its stated cycle. Confirm current requirements, eligibility, dates and funding on the official sources before relying on them.</p></main>;
}

export function PublicRecordDetail({ kind }: { kind: DirectoryKind }) {
  const { id = '' } = useParams();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true; setData(null); setError('');
    const url = kind === 'universities' ? `/education/universities/${encodeURIComponent(id)}` : kind === 'programs' ? `/education/programs/${encodeURIComponent(id)}` : `/scholarships/${encodeURIComponent(id)}`;
    void api<any>(url).then(value => { if (active) setData(value); }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'This record could not be loaded.'); });
    return () => { active = false; };
  }, [kind, id]);
  if (error) return <main className="public-catalogue-page"><Link className="public-record-back" to={tabs.find(tab => tab.kind === kind)!.path}><ArrowLeft size={15}/>Back to {headings[kind].title}</Link><section className="public-directory-state" role="alert"><h1>Record unavailable</h1><p>{error}</p><p>The record may have been removed from the published catalogue.</p></section></main>;
  if (!data) return <main className="public-catalogue-page" aria-busy="true"><section className="public-directory-state" role="status"><h1>Loading published record…</h1><p>Retrieving source and evidence details.</p></section></main>;

  const correctionType=kind==='programs'?'program':kind==='universities'?'university':'scholarship';
  const correctionFields=kind==='universities'
    ? ['official_name','country_code','city','region','institution_type','description','website_url']
    : kind==='programs'
      ? ['official_title','university_id','degree_level','subject','duration_months','tuition_amount','tuition_currency','tuition_period','teaching_language','application_url','entry_year','requirements','applicant_country_eligibility']
      : ['title','organization','country_code','degree_level','subject','summary','funding_coverage','award_amount','award_currency','duration_months','deadline','application_url','entry_year','applicant_country_eligibility'];
  const correction=<CatalogueCorrectionPanel recordType={correctionType} recordId={id} sources={data.sources??[]} fields={correctionFields}/>;

  if (kind === 'universities') {
    const item = data.university as University;
    return <DetailFrame kind={kind} name={item.official_name} subtitle={[item.city, item.region, item.country_code, item.institution_type].filter(Boolean).join(' · ')} correction={correction}><div className="public-detail-columns"><section className="public-detail-card"><Verification value={item.verification_status}/><p>{item.description || 'No institution overview is stated in this record.'}</p>{item.website_url && <a href={item.website_url} target="_blank" rel="noreferrer">Official website <ExternalLink size={13}/></a>}<EvidenceList evidence={data.evidence}/><SourceList sources={data.sources}/></section><section className="public-detail-card"><h2>Published programmes</h2>{data.programs.length ? data.programs.map((program: Program) => <Link className="public-related-record" key={program.id} to={recordPath('programs', program.id)}><span><b>{program.official_title}</b><small>{program.degree_level} · {program.subject}{program.teaching_language ? ` · ${program.teaching_language}` : ''}</small></span><ArrowUpRight size={14}/></Link>) : <p>No programmes are currently published for this institution.</p>}</section></div></DetailFrame>;
  }
  if (kind === 'programs') {
    const item = data.program as Program;
    return <DetailFrame kind={kind} name={item.official_title} subtitle={`${item.degree_level} · ${item.subject} · ${item.university_name} · ${item.country_code}`} correction={correction}><div className="public-detail-columns"><section className="public-detail-card"><Verification value={item.verification_status}/><Link className="public-related-record" to={recordPath('universities', item.university_id)}><span><b>{item.university_name}</b><small>University record</small></span><ArrowUpRight size={14}/></Link><dl className="public-fact-list"><div><dt>Duration</dt><dd>{item.duration_months ? `${item.duration_months} months` : 'Not listed'}</dd></div><div><dt>Tuition</dt><dd>{item.tuition_amount ? `${item.tuition_amount} ${item.tuition_currency || ''} / ${item.tuition_period || 'period not stated'}` : 'Not listed'}</dd></div><div><dt>Teaching language</dt><dd>{item.teaching_language || 'Not listed'}</dd></div><div><dt>Entry year</dt><dd>{item.entry_year || 'Not specified'}</dd></div></dl>{item.application_url && <a href={item.application_url} target="_blank" rel="noreferrer">Application page <ExternalLink size={13}/></a>}<EvidenceList evidence={data.evidence}/><SourceList sources={data.sources}/></section><section className="public-detail-card"><h2>Admission requirements on record</h2>{data.requirements.length ? <ul className="public-requirements">{data.requirements.map((row: Requirement) => <li key={row.id}><b>{row.label}</b><span>{row.value_text || [row.value_number, row.unit].filter(Boolean).join(' ') || 'Details unavailable'}</span><small>{row.requirement_type} · {verificationLabel(row.verification_status)}{row.entry_year ? ` · Entry ${row.entry_year}` : ''}</small>{row.source_url&&<a href={row.source_url} target="_blank" rel="noreferrer">{row.source_title||'Requirement source'} <ExternalLink size={12}/></a>}</li>)}</ul> : <p>No sourced requirements are listed. Check the official programme page.</p>}</section></div></DetailFrame>;
  }
  const item = data.scholarship as Scholarship;
  return <DetailFrame kind={kind} name={item.title} subtitle={`${item.organization} · ${item.degree_level}${item.subject ? ` · ${item.subject}` : ''}${item.country_code ? ` · ${item.country_code}` : ''}`} correction={correction}><div className="public-detail-columns"><section className="public-detail-card"><Verification value={item.verification_status}/><p>{item.summary || 'No award summary is stated in this record.'}</p><dl className="public-fact-list"><div><dt>Funding</dt><dd>{item.funding_coverage || 'Not listed'}</dd></div><div><dt>Award amount</dt><dd>{item.award_amount ? `${item.award_amount} ${item.award_currency || ''}` : 'Not listed'}</dd></div><div><dt>Deadline</dt><dd>{item.deadline || 'Not specified'}</dd></div><div><dt>Entry year</dt><dd>{item.entry_year || 'Not specified'}</dd></div></dl>{item.application_url && <a href={item.application_url} target="_blank" rel="noreferrer">Application page <ExternalLink size={13}/></a>}<EvidenceList evidence={data.evidence}/><SourceList sources={data.sources}/></section><section className="public-detail-card"><h2>Eligibility details on record</h2>{data.requirements.length ? <ul className="public-requirements">{data.requirements.map((row: Requirement) => <li key={row.id}><b>{row.label}</b><span>{row.value_text || [row.value_number, row.unit].filter(Boolean).join(' ') || 'Details unavailable'}</span><small>{row.requirement_type} · {verificationLabel(row.verification_status)}{row.entry_year ? ` · Entry ${row.entry_year}` : ''}</small>{row.source_url&&<a href={row.source_url} target="_blank" rel="noreferrer">{row.source_title||'Eligibility source'} <ExternalLink size={12}/></a>}</li>)}</ul> : <p>Eligibility requirements are not attached to this record. Confirm nationality, degree, cycle and award conditions with the provider.</p>}</section></div></DetailFrame>;
}

export function PublicAboutPage() {
  usePageMetadata('About ProofPath', 'Learn how ProofPath combines source-led education research with private student planning tools.');
  return <main className="public-catalogue-page public-about-page"><header className="public-catalogue-heading"><span className="atlas-public-eyebrow">ABOUT · PROOFPATH AI</span><h1>Research you can trace. Plans you control.</h1><p>ProofPath helps students organise international education research and application work without hiding uncertainty or replacing official decisions.</p></header><div className="public-about-grid"><article><ShieldCheck size={20}/><h2>Evidence stays visible</h2><p>Published records retain source links, review status and field evidence. Missing facts stay unknown until a source supports them.</p></article><article><Search size={20}/><h2>Explore without an account</h2><p>Public directories show only reviewed catalogue records. Create an account when you want to save research and build a private plan.</p><Link to="/search">Search the catalogue <ArrowUpRight size={14}/></Link></article><article><BookOpen size={20}/><h2>Student-owned workspace</h2><p>Profiles, plans, saved items and documents are private to the account that created them. Matching is a planning aid, not an admissions decision.</p><Link to="/register">Create an account <ArrowUpRight size={14}/></Link></article></div><p className="public-record-caution">Universities and awarding organisations make admission, scholarship and visa decisions. Check current terms with their official sources.</p></main>;
}
