import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, Award, BookOpen, Building2, ExternalLink, Globe2, Search, ShieldAlert } from 'lucide-react';
import { api } from '../lib/api';
import { Button, Card, Eyebrow, StatePanel } from './ui';
import './source-listed-discovery.css';

export type SourceListedType = 'university' | 'programme' | 'scholarship';
type SourceListedItem = {
  id: string;
  recordKey: string;
  type: SourceListedType;
  name: string;
  countryCode: string | null;
  institutionName: string | null;
  degreeLevel: string | null;
  subject: string | null;
  city: string | null;
  sourceUrl: string;
  sourcePublisher: string;
  sourceRetrievedAt: string;
  sourceListed: true;
  verified: false;
};
type SourceListedResult = {
  release: { counts: Record<string, number> } | null;
  records: SourceListedItem[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
};

const labels: Record<SourceListedType, string> = { university: 'Universities', programme: 'Academic programmes', scholarship: 'Scholarships and awards' };
const singularLabels: Record<SourceListedType, string> = { university: 'University', programme: 'Academic programme', scholarship: 'Scholarship or award' };
const icons: Record<SourceListedType, typeof Building2> = { university: Building2, programme: BookOpen, scholarship: Award };
const shown = (value: string | null | undefined) => value?.trim() || 'Not available';

/** A separately labelled, live view over the public source-listed release. It never reads or writes verified catalogue tables. */
export function SourceListedCatalogueSection({
  type,
  query: initialQuery = '',
  country: initialCountry = '',
  degree: initialDegree = '',
  subject: initialSubject = '',
  title,
  description,
}: {
  type?: SourceListedType;
  query?: string;
  country?: string;
  degree?: string;
  subject?: string;
  title?: string;
  description?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [country, setCountry] = useState(initialCountry);
  const [degree, setDegree] = useState(initialDegree);
  const [subject, setSubject] = useState(initialSubject);
  const [institution, setInstitution] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<SourceListedResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState('');
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState('');

  useEffect(() => { setQuery(initialQuery); setPage(1); }, [initialQuery]);
  useEffect(() => { setCountry(initialCountry); setPage(1); }, [initialCountry]);
  useEffect(() => { setDegree(initialDegree); setPage(1); }, [initialDegree]);
  useEffect(() => { setSubject(initialSubject); setPage(1); }, [initialSubject]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({ page: String(page), pageSize: '9', sort: 'name' });
      if (type) params.set('type', type);
      if (query.trim()) params.set('q', query.trim());
      if (/^[a-z]{2}$/i.test(country.trim())) params.set('country', country.trim().toUpperCase());
      if (degree.trim()) params.set('degree', degree.trim());
      if (subject.trim()) params.set('subject', subject.trim());
      if (institution.trim()) params.set('institution', institution.trim());
      void api<SourceListedResult>(`/source-listed-discovery?${params}`).then(result => {
        if (active) setData(result);
      }).catch(cause => {
        if (active) setError(cause instanceof Error ? cause.message : 'Source-listed records could not be loaded.');
      }).finally(() => { if (active) setLoading(false); });
    }, 180);
    return () => { active = false; window.clearTimeout(timer); };
  }, [type, query, country, degree, subject, institution, page]);

  const setFilter = (setter: (value: string) => void, value: string) => { setter(value); setPage(1); };
  const browseHref = `/app/source-listed-discovery${type ? `?type=${type}` : ''}`;

  async function savePrivate(item: SourceListedItem) {
    setSaving(item.recordKey); setSaveError('');
    try {
      const response = await api<{ opportunity: { id: string } }>('/personal-opportunities', {
        method: 'POST',
        body: JSON.stringify({
          kind: item.type,
          opportunityName: item.name,
          institution: item.institutionName ?? (item.type === 'university' ? item.name : ''),
          countryCode: item.countryCode,
          degreeLevel: item.degreeLevel ?? '',
          programmeName: item.type === 'programme' ? item.name : '',
          officialWebsiteUrl: item.sourceUrl,
          personalNotes: `Saved from Source-Listed Discovery. This listing is not independently verified. Publisher: ${item.sourcePublisher}. Source captured ${item.sourceRetrievedAt}.`,
          priority: 'normal',
          personalStatus: 'saved',
        }),
      });
      setSaved(current => ({ ...current, [item.recordKey]: response.opportunity.id }));
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : 'Could not save this listing to your private library.');
    } finally { setSaving(''); }
  }

  return <section className="source-listed-embed" aria-labelledby={type ? `source-listed-${type}-title` : 'source-listed-all-title'}>
    <header className="source-listed-embed-heading">
      <div className="source-listed-embed-icon"><Globe2 size={18}/></div>
      <div><Eyebrow>SOURCE-LISTED · SEPARATE FROM VERIFIED CATALOGUE</Eyebrow><h2 id={type ? `source-listed-${type}-title` : 'source-listed-all-title'}>{title || (type ? `${labels[type]} to explore` : 'More listings to explore')}</h2><p>{description || 'These identities come from a separately published source listing. They are not independently verified and are not used as eligibility or admission evidence.'}</p></div>
      <Link className="source-listed-embed-browse" to={browseHref}>Open full discovery <ArrowUpRight size={14}/></Link>
    </header>
    <div className="source-listed-embed-status" role="note"><ShieldAlert size={15}/><span>Source-listed · Not independently verified. Unknown facts remain unavailable; confirm current information with the linked publisher.</span></div>
    <Card className="source-listed-embed-filters">
      <label className="source-listed-embed-search"><Search size={15}/><input value={query} onChange={event => setFilter(setQuery, event.target.value)} placeholder={type === 'scholarship' ? 'Search award or provider' : type === 'programme' ? 'Search programme or university' : 'Search name'} aria-label="Search source-listed records"/></label>
      <label><span>Country code</span><input value={country} maxLength={2} onChange={event => setFilter(setCountry, event.target.value.toUpperCase())} placeholder="Any country" aria-label="Filter source-listed records by country code"/></label>
      {(type === 'programme' || type === 'scholarship' || !type) && <label><span>{type === 'scholarship' ? 'Provider' : 'University or provider'}</span><input value={institution} onChange={event => setFilter(setInstitution, event.target.value)} placeholder="Any institution" aria-label="Filter by institution or provider"/></label>}
      {(type === 'programme' || type === 'scholarship' || !type) && <label><span>Degree level</span><input value={degree} onChange={event => setFilter(setDegree, event.target.value)} placeholder="Any degree" aria-label="Filter by degree level"/></label>}
      {(type === 'programme' || type === 'scholarship' || !type) && <label><span>Subject</span><input value={subject} onChange={event => setFilter(setSubject, event.target.value)} placeholder="Any subject" aria-label="Filter by subject"/></label>}
      <span className="source-listed-embed-count">{data?.pagination.total ?? 0} listed</span>
    </Card>
    {saveError && <p className="source-listed-embed-error" role="alert">{saveError}</p>}
    {error ? <StatePanel tone="error" title="Source-listed records unavailable" text={error}/> : loading && !data ? <StatePanel tone="loading" title="Loading available listings" text="Checking the currently published source-listed release…"/> : data?.records.length ? <>
      <div className="source-listed-embed-grid">{data.records.map(item => {
        const Icon = icons[item.type];
        const privateId = saved[item.recordKey];
        return <article className="source-listed-embed-card" key={`${item.type}:${item.recordKey}`}>
          <div className="source-listed-embed-card-top"><span><Icon size={14}/>{singularLabels[item.type]}</span><span title="This record has not been independently verified">Source-listed</span></div>
          <Link className="source-listed-embed-title" to={`/app/source-listed-discovery/${item.type}/${encodeURIComponent(item.recordKey)}`}><h3>{item.name}</h3></Link>
          <p>{shown(item.institutionName)}</p>
          <div className="source-listed-embed-facts"><span>{shown(item.countryCode)}{item.city ? ` · ${item.city}` : ''}</span>{item.degreeLevel && <span>{item.degreeLevel}</span>}{item.subject && <span>{item.subject}</span>}</div>
          <div className="source-listed-embed-source"><a href={item.sourceUrl} target="_blank" rel="noreferrer">{item.sourcePublisher} <ExternalLink size={12}/></a><small>{item.sourceRetrievedAt ? `Source captured ${new Date(`${item.sourceRetrievedAt}T00:00:00`).toLocaleDateString()}` : 'Source date not available'}</small></div>
          {privateId ? <div className="source-listed-embed-saved"><span role="status">Saved privately · unverified</span><Link to={`/app/personal-opportunities/${privateId}`}>Continue planning <ArrowUpRight size={13}/></Link></div> : <Button variant="secondary" disabled={saving === item.recordKey} onClick={() => void savePrivate(item)}>{saving === item.recordKey ? 'Saving…' : 'Save to personal opportunities'}</Button>}
        </article>;
      })}</div>
      <nav className="source-listed-embed-pager" aria-label="Source-listed result pages"><span>Page {data.pagination.page} of {Math.max(1, data.pagination.totalPages)} · {data.pagination.total} records</span><div><Button variant="secondary" disabled={page <= 1 || loading} onClick={() => setPage(value => Math.max(1, value - 1))}><ArrowLeft size={14}/> Previous</Button><Button variant="secondary" disabled={page >= data.pagination.totalPages || loading} onClick={() => setPage(value => value + 1)}>Next <ArrowRight size={14}/></Button></div></nav>
    </> : <StatePanel title={data?.release ? 'No source-listed results match' : 'No source-listed release is available'} text={data?.release ? 'Try another search term or filter. The verified catalogue remains separate.' : 'The public discovery release is not available right now.'}/>}
  </section>;
}

export function SourceListedCountCard() {
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  useEffect(() => { let active = true; void api<SourceListedResult>('/source-listed-discovery?page=1&pageSize=1').then(result => { if (active && result.release) setCounts(result.release.counts); }).catch(() => undefined); return () => { active = false; }; }, []);
  return <Card className="source-listed-count-card"><div><Eyebrow>AVAILABLE TO EXPLORE</Eyebrow><h2>Source-listed discovery</h2><p>Separate from the verified catalogue. These records have not been independently verified.</p></div><div className="source-listed-count-card-counts"><span><b>{counts?.universities ?? '—'}</b> universities</span><span><b>{counts?.programmes ?? '—'}</b> programmes</span><span><b>{counts?.scholarships ?? '—'}</b> scholarships</span></div><Link className="button button-secondary" to="/app/source-listed-discovery">Browse available listings <ArrowUpRight size={14}/></Link></Card>;
}
