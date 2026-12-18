import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowLeftRight, ArrowUpRight, BookOpen, Building2, Check, ChevronLeft, ChevronRight, CircleAlert, ExternalLink, FileCheck2, Globe2, Search, ShieldAlert, Upload, WalletCards } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../auth';
import { Button, Card, Eyebrow, StatePanel } from './ui';
import './source-listed-discovery.css';

type RecordType = 'university' | 'programme' | 'scholarship';
type SourceListedRecord = {
  id: string;
  recordKey: string;
  type: RecordType;
  name: string;
  countryCode: string | null;
  institutionName: string | null;
  degreeLevel: string | null;
  subject: string | null;
  city: string | null;
  region: string | null;
  sourceUrl: string;
  sourcePublisher: string;
  sourceRetrievedAt: string;
  sourceSha256: string;
  sourceListed: true;
  verified: false;
};
type PageResponse = {
  release: { key: string; sha256: string; counts?: Record<string, number>; publishedAt?: string } | null;
  records: SourceListedRecord[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
};
type AdminRelease = {
  id: string;
  release_key: string;
  manifest_sha256: string;
  content_sha256: string;
  state: 'prepared' | 'published' | 'withdrawn';
  counts: { universities: number; programmes: number; scholarships: number; total: number };
  record_count: number;
  manifest: Record<string, unknown>;
  prepared_at: string;
  published_at: string | null;
};

const placeholder = (value: string | null | undefined) => value?.trim() || 'Not available';
const typeLabel: Record<RecordType, string> = { university: 'University', programme: 'Academic programme', scholarship: 'Scholarship or award' };
const iconFor: Record<RecordType, typeof Building2> = { university: Building2, programme: BookOpen, scholarship: WalletCards };

function SourceListedLabels() {
  return <div className="source-listed-labels" aria-label="Record status"><span><Globe2 size={13}/>Source-listed</span><span><ShieldAlert size={13}/>Not independently verified</span></div>;
}

export function SourceListedDiscoveryPage() {
  const { type: detailType, recordKey = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const kind = params.get('type') || '';
  const type = (kind && ['university', 'programme', 'scholarship'].includes(kind) ? kind : '') as RecordType | '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [search, setSearch] = useState(params.get('q') || '');
  const [country, setCountry] = useState(params.get('country') || '');
  const [sort, setSort] = useState(params.get('sort') || 'name');
  const [data, setData] = useState<PageResponse | null>(null);
  const [detail, setDetail] = useState<{ release: { key: string; sha256: string }; record: SourceListedRecord; relatedUniversity: { recordKey: string; name: string; countryCode: string | null } | null; relatedProgrammes?: Array<{ recordKey: string; name: string; degreeLevel: string | null }> } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [savedRecordId, setSavedRecordId] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSearch(params.get('q') || '');
    setCountry(params.get('country') || '');
    setSort(params.get('sort') || 'name');
  }, [params]);

  useEffect(() => {
    if (!detailType || !recordKey) {
      setDetail(null);
      const timer = window.setTimeout(() => {
        setLoading(true); setError('');
        const query = new URLSearchParams({ page: String(page), pageSize: '24', sort });
        if (search.trim()) query.set('q', search.trim());
        if (country.trim()) query.set('country', country.trim().toUpperCase().slice(0, 2));
        if (type) query.set('type', type);
        void api<PageResponse>(`/source-listed-discovery?${query}`).then(setData).catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not load source-listed discovery.')).finally(() => setLoading(false));
      }, 160);
      return () => window.clearTimeout(timer);
    }
    setLoading(true); setError(''); setSavedRecordId(''); setSaveError('');
    void api<NonNullable<typeof detail>>(`/source-listed-discovery/${detailType}/${encodeURIComponent(recordKey)}`).then(setDetail).catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not load this source-listed record.')).finally(() => setLoading(false));
  }, [detailType, recordKey, type, page, search, country, sort]);

  const changeFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    next.delete('page');
    setParams(next, { replace: true });
  };
  const setPage = (nextPage: number) => {
    const next = new URLSearchParams(params);
    next.set('page', String(nextPage));
    setParams(next);
  };

  async function saveToPersonalLibrary(record: SourceListedRecord) {
    setSaving(true); setSaveError('');
    try {
      const kind = record.type === 'programme' ? 'programme' : record.type;
      const saved = await api<{ opportunity: { id: string } }>('/personal-opportunities', {
        method: 'POST',
        body: JSON.stringify({
          kind,
          opportunityName: record.name,
          institution: record.institutionName ?? (record.type === 'university' ? record.name : ''),
          countryCode: record.countryCode,
          degreeLevel: record.degreeLevel ?? '',
          programmeName: record.type === 'programme' ? record.name : '',
          tuitionAmount: null,
          tuitionCurrency: null,
          duration: '',
          intake: '',
          applicationDeadline: null,
          officialWebsiteUrl: record.sourceUrl,
          applicationUrl: null,
          eligibilityInfo: '',
          fundingDetails: '',
          personalNotes: `Saved from Source-Listed Discovery. This record is not independently verified. Source: ${record.sourceUrl}`,
          priority: 'normal',
          personalStatus: 'saved',
        }),
      });
      setSavedRecordId(saved.opportunity.id);
    } catch (reason) {
      setSaveError(reason instanceof Error ? reason.message : 'Could not save this record privately.');
    } finally {
      setSaving(false);
    }
  }

  if (detailType && recordKey) {
    if (error) return <main className="page-content source-listed-page"><Link className="source-listed-back" to="/app/source-listed-discovery"><ArrowLeft size={15}/> Source-Listed Discovery</Link><StatePanel tone="error" title="Record unavailable" text={error}/></main>;
    if (loading || !detail) return <main className="page-content source-listed-page"><StatePanel tone="loading" title="Loading source-listed record" text="Retrieving its public source reference…"/></main>;
    const record = detail.record;
    const Icon = iconFor[record.type];
    return <main className="page-content source-listed-page">
      <Link className="source-listed-back" to={`/app/source-listed-discovery${type ? `?type=${type}` : ''}`}><ArrowLeft size={15}/> Back to discovery</Link>
      <header className="source-listed-heading"><div className="source-listed-heading-icon"><Icon size={22}/></div><div><Eyebrow>SOURCE-LISTED DISCOVERY · {typeLabel[record.type].toUpperCase()}</Eyebrow><h1>{record.name}</h1><p>{[record.institutionName, record.city, record.countryCode].filter(Boolean).join(' · ') || 'Institution and location details are not available.'}</p></div><SourceListedLabels/></header>
      <div className="source-listed-detail-grid">
        <Card className="source-listed-main-card">
          <div className="source-listed-status-note"><CircleAlert size={16}/><p>This identity appears in an official-source research listing. It has <b>not</b> been independently verified or approved for the Verified Catalogue. Confirm all current details with the publisher before relying on them.</p></div>
          <SourceListedLabels/>
          <div className="source-listed-facts">
            <Fact label="Country" value={record.countryCode}/><Fact label="Institution / provider" value={record.institutionName}/>
            <Fact label="City" value={record.city}/><Fact label="Region" value={record.region}/>
            <Fact label="Degree level" value={record.degreeLevel}/><Fact label="Subject" value={record.subject}/>
            <Fact label="Tuition" value={null}/><Fact label="Duration" value={null}/>
            <Fact label="Application deadline" value={null}/><Fact label="Admission requirements" value={null}/>
            <Fact label="Funding amount or coverage" value={null}/>
          </div>
          {detail.relatedUniversity && <section className="source-listed-relationship"><Eyebrow>UNIVERSITY RELATIONSHIP</Eyebrow><Link to={`/app/source-listed-discovery/university/${encodeURIComponent(detail.relatedUniversity.recordKey)}`}><Building2 size={16}/><span><b>{detail.relatedUniversity.name}</b><small>{detail.relatedUniversity.countryCode || 'Not available'} · Source-listed, not independently verified</small></span><ArrowUpRight size={15}/></Link></section>}
          {detail.relatedProgrammes?.length ? <section className="source-listed-relationship"><Eyebrow>PROGRAMMES LISTED WITH THIS UNIVERSITY</Eyebrow>{detail.relatedProgrammes.map(programme => <Link key={programme.recordKey} to={`/app/source-listed-discovery/programme/${encodeURIComponent(programme.recordKey)}`}><BookOpen size={16}/><span><b>{programme.name}</b><small>{programme.degreeLevel || 'Degree level not available'} · Source-listed</small></span><ArrowUpRight size={15}/></Link>)}</section> : null}
        </Card>
        <Card className="source-listed-source-card"><Eyebrow>PUBLIC SOURCE REFERENCE</Eyebrow><h2>{record.sourcePublisher}</h2><p>Source captured {record.sourceRetrievedAt ? new Date(`${record.sourceRetrievedAt}T00:00:00`).toLocaleDateString() : 'Not available'}.</p><a className="source-listed-source-link" href={record.sourceUrl} target="_blank" rel="noreferrer"><span>Open source page</span><ExternalLink size={15}/></a><small className="source-listed-hash">SHA-256<br/><code>{record.sourceSha256}</code></small>
          <div className="source-listed-save"><h3>Keep this option in your workspace</h3><p>Saving creates a private student-provided copy. It stays unverified and can be compared or linked to a study pathway from your personal library.</p>{savedRecordId ? <><p className="source-listed-saved" role="status"><Check size={15}/> Saved privately. No catalogue record was changed.</p><Link className="button button-secondary" to={`/app/personal-opportunities/${savedRecordId}`}>Open private record <ArrowUpRight size={14}/></Link><Link className="source-listed-compare-link" to="/app/personal-opportunities">Compare saved options <ArrowLeftRight size={14}/></Link></> : <Button disabled={saving} onClick={() => void saveToPersonalLibrary(record)}>{saving ? 'Saving…' : 'Save to personal opportunities'}</Button>}{saveError && <p className="source-listed-error" role="alert">{saveError}</p>}</div>
        </Card>
      </div>
    </main>;
  }

  return <main className="page-content source-listed-page">
    <header className="source-listed-heading"><div className="source-listed-heading-icon"><Globe2 size={22}/></div><div><Eyebrow>DISCOVER · SEPARATE FROM VERIFIED CATALOGUE</Eyebrow><h1>Source-Listed Discovery</h1><p>Browse identities named in captured official-source listings. This is a discovery index, not a verification or eligibility service.</p></div><SourceListedLabels/></header>
    <div className="source-listed-separation"><ShieldAlert size={17}/><p>The existing Verified Catalogue and its publication gates are unchanged. Source-listed records are excluded from AI eligibility, admission, tuition, scholarship and visa evidence.</p></div>
    {error ? <StatePanel tone="error" title="Discovery directory unavailable" text={error}/> : loading ? <StatePanel tone="loading" title="Loading source-listed identities" text="Checking the separately published discovery dataset…"/> : !data?.release ? <StatePanel title="No source-listed release is public yet" text="The source-listed dataset is prepared separately and stays hidden until the exact release is approved and published through the Administrator workflow."/> : <>
      <nav className="source-listed-tabs" aria-label="Source-listed catalogue types">
        <button className={!type ? 'active' : ''} onClick={() => changeFilter('type', '')}>All categories <span>{data.release?.counts?.total ?? data.pagination.total}</span></button>
        {(['university', 'programme', 'scholarship'] as const).map(value => <button key={value} className={type === value ? 'active' : ''} onClick={() => changeFilter('type', value)}>{typeLabel[value]}<span>{data.release?.counts?.[value === 'programme' ? 'programmes' : value === 'scholarship' ? 'scholarships' : 'universities'] ?? '—'}</span></button>)}
      </nav>
      <Card className="source-listed-filters"><label className="source-listed-search"><Search size={16}/><input value={search} onChange={event => changeFilter('q', event.target.value)} placeholder="Search names, institution or subject" aria-label="Search source-listed records"/></label><label><span>Country</span><input value={country} onChange={event => changeFilter('country', event.target.value.toUpperCase().slice(0,2))} maxLength={2} placeholder="Any country" aria-label="Filter by country code"/></label><label><span>Sort by</span><select value={sort} onChange={event => changeFilter('sort', event.target.value)}><option value="name">Name</option><option value="institution">Institution</option><option value="country">Country</option></select></label><span className="source-listed-result-count">{data.pagination.total} listed</span></Card>
      {data.records.length ? <div className="source-listed-grid">{data.records.map(record => { const Icon = iconFor[record.type]; return <article className="source-listed-card" key={`${record.type}:${record.recordKey}`}><div className="source-listed-card-top"><span className="source-listed-type"><Icon size={14}/>{typeLabel[record.type]}</span><span className="source-listed-stamp">Source-listed</span></div><Link to={`/app/source-listed-discovery/${record.type}/${encodeURIComponent(record.recordKey)}`}><h2>{record.name}</h2></Link><p>{placeholder(record.institutionName)}</p><div className="source-listed-card-meta"><span>{placeholder(record.countryCode)}</span><span>{placeholder(record.degreeLevel)}</span></div><span className="source-listed-unverified"><ShieldAlert size={13}/>Not independently verified</span><a href={record.sourceUrl} target="_blank" rel="noreferrer" onClick={event => event.stopPropagation()}>{record.sourcePublisher} <ExternalLink size={12}/></a></article>; })}</div> : <StatePanel title="No records match these filters" text="Try another search term, category, or country filter."/>}
      <div className="source-listed-pagination"><span>Page {data.pagination.page} of {Math.max(1, data.pagination.totalPages)} · {data.pagination.total} records</span><div><Button variant="secondary" disabled={data.pagination.page <= 1} onClick={() => setPage(data.pagination.page - 1)}><ChevronLeft size={15}/>Previous</Button><Button variant="secondary" disabled={data.pagination.page >= data.pagination.totalPages} onClick={() => setPage(data.pagination.page + 1)}>Next<ChevronRight size={15}/></Button></div></div>
    </>}
  </main>;
}

function Fact({ label, value }: { label: string; value: string | null | undefined }) { return <div><small>{label}</small><b>{placeholder(value)}</b></div>; }

export function AdminSourceListedReleasePage() {
  const { user } = useAuth();
  const [releases, setReleases] = useState<AdminRelease[]>([]);
  const [releaseRecords, setReleaseRecords] = useState<Record<string, unknown>[]>([]);
  const [manifestText, setManifestText] = useState('');
  const [recordsText, setRecordsText] = useState('');
  const [manifestSha, setManifestSha] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const latest = releases[0];
  const parsedManifest = useMemo(() => { try { return manifestText ? JSON.parse(manifestText) as Record<string, unknown> : null; } catch { return null; } }, [manifestText]);

  async function load() {
    try {
      const result = await api<{ releases: AdminRelease[] }>('/admin/source-listed-discovery/releases');
      setReleases(result.releases);
      if (result.releases[0]) {
        const records = await api<{ records: Record<string, unknown>[] }>(`/admin/source-listed-discovery/releases/${encodeURIComponent(result.releases[0].release_key)}/records?page=${page}&pageSize=30`);
        setReleaseRecords(records.records);
      } else setReleaseRecords([]);
      setError('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Administrator release review is unavailable.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, [page]);

  async function readFile(event: ChangeEvent<HTMLInputElement>, setValue: (value: string) => void) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 1_600_000) { setError('The selected package file is too large.'); return; }
    setValue(await file.text()); setError(''); setNotice('');
  }

  async function inspectPackage() {
    setError(''); setNotice('');
    try {
      const manifest = JSON.parse(manifestText) as { contentSha256?: string; counts?: Record<string, number>; releaseKey?: string };
      const records = JSON.parse(recordsText) as unknown[];
      const bytes = new TextEncoder().encode(recordsText);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const contentHash = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
      if (contentHash !== manifest.contentSha256) throw new Error('The records file hash does not match the manifest.');
      if (!Array.isArray(records) || records.length !== manifest.counts?.total) throw new Error('The release counts do not match records.json.');
      const totals = records.reduce<Record<string, number>>((counts, item) => { const kind = String((item as { type?: unknown }).type); counts[kind] = (counts[kind] || 0) + 1; return counts; }, {});
      if (totals.university !== manifest.counts?.universities || totals.programme !== manifest.counts?.programmes || totals.scholarship !== manifest.counts?.scholarships) throw new Error('Per-catalogue counts do not match the release manifest.');
      const manifestDigest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(manifestText));
      setManifestSha([...new Uint8Array(manifestDigest)].map(value => value.toString(16).padStart(2, '0')).join(''));
      setNotice(`Package verified locally: ${records.length} source-listed records. No database change was made.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not validate the selected package.'); }
  }

  async function importPrepared() {
    if (!manifestText || !recordsText || !manifestSha) { setError('Select and validate both the manifest and records JSON first.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await api<{ state: string; manifestSha256: string; recordCount: number }>('/admin/source-listed-discovery/imports', { method: 'POST', body: JSON.stringify({ manifestText, recordsText }) });
      setManifestSha(result.manifestSha256); setNotice(`Imported ${result.recordCount} records into the private prepared queue. Public discovery remains unchanged.`); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The prepared release could not be imported.'); }
    finally { setBusy(false); }
  }

  async function publish() {
    if (!latest || manifestSha !== latest.manifest_sha256.trim() || confirmation !== 'PUBLISH SOURCE-LISTED DISCOVERY') { setError('Confirm the exact current release hash and type the required publication phrase.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      await api(`/admin/source-listed-discovery/releases/${encodeURIComponent(latest.release_key)}/publish`, { method: 'POST', body: JSON.stringify({ manifestSha256: manifestSha, confirmationText: confirmation }) });
      setNotice('The source-listed release was published. It remains explicitly unverified and separate from the Verified Catalogue.'); setConfirmation(''); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The release was not published.'); }
    finally { setBusy(false); }
  }

  return <main className="page-content source-listed-admin-page">
    <header className="source-listed-heading"><div className="source-listed-heading-icon"><FileCheck2 size={22}/></div><div><Eyebrow>ADMIN / DISCOVERY RELEASE GATE</Eyebrow><h1>Source-Listed Release Review</h1><p>Inspect the exact public-safe dataset, import it privately, and publish only after owner approval of its manifest hash.</p></div></header>
    <div className="source-listed-separation"><ShieldAlert size={17}/><p>Administrator: {user?.display_name || user?.email}. Publication exposes only names, available identity fields and official source references with a “Not independently verified” label. It cannot approve or publish Verified Catalogue records.</p></div>
    {error && <StatePanel tone="error" title="Release action blocked" text={error}/ >}{notice && <p className="source-listed-notice" role="status"><Check size={15}/>{notice}</p>}
    {loading ? <StatePanel tone="loading" title="Loading release queue" text="Checking private prepared releases…"/> : <>
      {(!latest || latest.state !== 'prepared') && <Card className="source-listed-upload-card"><div><Eyebrow>PREPARE PRIVATE RELEASE</Eyebrow><h2>Load the release package</h2><p>Select the exact <code>manifest.json</code> and <code>records.json</code> files. Validation runs locally first; import writes only to the separate source-listed release tables in prepared state.</p></div><label className="source-listed-file"><span><Upload size={15}/> Manifest JSON</span><input type="file" accept="application/json,.json" onChange={event => void readFile(event, setManifestText)}/></label><label className="source-listed-file"><span><Upload size={15}/> Records JSON</span><input type="file" accept="application/json,.json" onChange={event => void readFile(event, setRecordsText)}/></label>{parsedManifest && <div className="source-listed-package-preview"><b>{String(parsedManifest.releaseKey || 'Unnamed release')}</b><span>{JSON.stringify(parsedManifest.counts || {})}</span><small>Prepared status only · owner approval required before publication</small></div>}<div className="source-listed-admin-actions"><Button variant="secondary" disabled={!manifestText || !recordsText || busy} onClick={() => void inspectPackage()}>Validate package</Button><Button disabled={!manifestSha || busy} onClick={() => void importPrepared()}>{busy ? 'Importing…' : 'Import to private prepared queue'}</Button></div>{manifestSha && <small className="source-listed-hash">Manifest SHA-256<br/><code>{manifestSha}</code></small>}</Card>}
      {latest && <Card className="source-listed-release-card"><div className="card-heading"><div><Eyebrow>{latest.state.toUpperCase()} RELEASE</Eyebrow><h2>{latest.release_key}</h2></div><span className={`source-listed-release-state state-${latest.state}`}>{latest.state}</span></div><div className="source-listed-counts"><Fact label="Universities" value={String(latest.counts.universities)}/><Fact label="Programmes" value={String(latest.counts.programmes)}/><Fact label="Scholarships" value={String(latest.counts.scholarships)}/><Fact label="Total records" value={String(latest.record_count)}/></div><small className="source-listed-hash">Manifest SHA-256<br/><code>{latest.manifest_sha256.trim()}</code></small><p>{String(latest.manifest.fieldPolicy || '')}</p>{latest.state === 'prepared' && <div className="source-listed-publication-gate"><label className="field"><span>Reviewed manifest SHA-256</span><input value={manifestSha} onChange={event => setManifestSha(event.target.value.trim().toLowerCase())} autoComplete="off"/></label><label className="field"><span>Type <code>PUBLISH SOURCE-LISTED DISCOVERY</code> after owner approval</span><input value={confirmation} onChange={event => setConfirmation(event.target.value)} autoComplete="off"/></label><Button disabled={busy || confirmation !== 'PUBLISH SOURCE-LISTED DISCOVERY' || manifestSha !== latest.manifest_sha256.trim()} onClick={() => void publish()}>Publish this source-listed dataset</Button></div>}{latest.state === 'published' && <p className="source-listed-saved"><Check size={15}/> Published at {latest.published_at ? new Date(latest.published_at).toLocaleString() : 'Not available'} by a recorded Administrator.</p>}</Card>}
      {latest && <Card className="source-listed-review-list"><div className="card-heading"><div><Eyebrow>RECORDS · PAGE {page}</Eyebrow><h2>Prepared public records</h2></div><div className="source-listed-page-actions"><Button variant="secondary" disabled={page <= 1} onClick={() => setPage(value => Math.max(1, value - 1))}>Previous</Button><Button variant="secondary" disabled={page * 30 >= latest.record_count} onClick={() => setPage(value => value + 1)}>Next</Button></div></div>{releaseRecords.map((item, index) => <article className="source-listed-admin-row" key={`${String(item.entity_type)}:${String(item.record_key)}`}><div><span>{String(item.entity_type)} · Source-listed · Not independently verified</span><b>{String(item.display_name)}</b><small>{[item.institution_name, item.country_code, item.degree_level].filter(Boolean).join(' · ') || 'Not available'}</small></div><a href={String(item.source_url)} target="_blank" rel="noreferrer">Source {index + 1} <ExternalLink size={13}/></a></article>)}{!releaseRecords.length && <p>No records have been imported to the private queue.</p>}</Card>}
    </>}
  </main>;
}
