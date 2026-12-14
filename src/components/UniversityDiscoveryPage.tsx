import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ExternalLink, GraduationCap, MapPin, Search, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { Button, Card, Eyebrow, StatePanel } from './ui';
import './university-discovery.css';

type PathfinderProfile = { subject?: string | null; degree_level?: string | null; preferred_countries?: string[] | null };
type DiscoveryHit = { title: string; url: string; snippet: string; matchedQuery: string; discoveryStatus: 'unverified_lead'; catalogueStatus: 'not_a_catalogue_record' };
type DiscoveryResponse = { provider: string; queries: string[]; retrievedAt: string; resultCount: number; results: DiscoveryHit[]; notice: string };

export function UniversityDiscoveryPage() {
  const [subject, setSubject] = useState('');
  const [degree, setDegree] = useState('');
  const [countries, setCountries] = useState('');
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<DiscoveryResponse | null>(null);
  const userEdited = useRef({ subject: false, degree: false, countries: false });

  useEffect(() => {
    void api<{ profile: PathfinderProfile | null }>('/pathfinder/profile')
      .then(({ profile }) => {
        if (!profile) return;
        if (!userEdited.current.subject) setSubject(profile.subject ?? '');
        if (!userEdited.current.degree) setDegree(profile.degree_level ?? '');
        if (!userEdited.current.countries) setCountries((profile.preferred_countries ?? []).slice(0, 3).join(', '));
      })
      .catch(() => setError('Could not load your Pathfinder preferences. You can still enter your study direction below.'))
      .finally(() => setLoadingProfile(false));
  }, []);

  async function search(event: FormEvent) {
    event.preventDefault();
    setError('');
    setResult(null);
    const countryCodes = countries.split(/[ ,]+/).map(value => value.trim().toUpperCase()).filter(Boolean);
    if (countryCodes.some(value => !/^[A-Z]{2}$/.test(value)) || countryCodes.length > 3) {
      setError('Use up to three two-letter country codes, separated by commas.');
      return;
    }
    setSearching(true);
    try {
      setResult(await api<DiscoveryResponse>('/discovery/universities', {
        method: 'POST',
        body: JSON.stringify({ subject, degreeLevel: degree, countries: countryCodes }),
      }));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'University discovery is unavailable right now.');
    } finally { setSearching(false); }
  }

  return <main className="page-content university-discovery-page">
    <header className="page-heading university-discovery-heading">
      <div><Eyebrow>DISCOVER · LIVE WEB LEADS</Eyebrow><h1>Find universities to research</h1><p>Search for current institution pages using your study direction. Results are leads to verify, not ProofPath catalogue records.</p></div>
      <Link className="university-discovery-directory-link" to="/app/universities">Browse published directory <ExternalLink size={14}/></Link>
    </header>

    <Card className="university-discovery-form-card">
      <form onSubmit={event => void search(event)}>
        <div className="university-discovery-form-intro"><span className="university-discovery-icon"><Search size={19}/></span><div><h2>Set a focused search</h2><p>{loadingProfile ? 'Loading your saved Pathfinder direction…' : 'Your saved subject and destinations are prefilled when available.'}</p></div></div>
        <div className="university-discovery-fields">
          <label className="field"><span>Subject or field</span><input required minLength={2} maxLength={120} value={subject} onChange={event => { userEdited.current.subject = true; setSubject(event.target.value); }} placeholder="e.g. Computer Science"/></label>
          <label className="field"><span>Degree level</span><input maxLength={80} value={degree} onChange={event => { userEdited.current.degree = true; setDegree(event.target.value); }} placeholder="e.g. Bachelor"/></label>
          <label className="field"><span>Target countries <small>(up to 3 ISO codes)</small></span><input value={countries} onChange={event => { userEdited.current.countries = true; setCountries(event.target.value); }} placeholder="GB, CA, AU" aria-describedby="discovery-country-help"/><small id="discovery-country-help">Use two-letter codes such as GB, CA or AU.</small></label>
        </div>
        <div className="university-discovery-form-footer"><p><ShieldCheck size={15}/> Only subject, degree and country terms are sent to the search provider. Your name, email, CV, grades and uploaded files are not sent.</p><Button type="submit" disabled={searching || subject.trim().length < 2}><Search size={15}/>{searching ? 'Searching…' : 'Search university pages'}</Button></div>
      </form>
    </Card>

    {error && <div className="university-discovery-error" role="alert"><StatePanel tone="error" title="Discovery is unavailable" text={error}/></div>}
    {result && <section className="university-discovery-results" aria-live="polite">
      <div className="university-discovery-result-heading"><div><Eyebrow>{result.resultCount} WEB LEADS · {result.provider.toUpperCase()}</Eyebrow><h2>Review the original pages</h2><p>{result.notice}</p></div><span>Retrieved {new Date(result.retrievedAt).toLocaleString()}</span></div>
      {result.results.length === 0 ? <Card><StatePanel title="No results returned" text="Try a broader subject or remove one target country."/></Card> : <div className="university-discovery-grid">{result.results.map(hit => <Card className="university-discovery-result" key={`${hit.url}-${hit.matchedQuery}`}>
        <div className="university-discovery-result-label"><span><MapPin size={13}/> Search lead</span><span>Not verified</span></div>
        <h3><a href={hit.url} target="_blank" rel="noopener noreferrer">{hit.title} <ExternalLink size={13}/></a></h3>
        <p className="university-discovery-domain">{new URL(hit.url).hostname}</p>
        <p className="university-discovery-snippet">{hit.snippet || 'No preview text was returned. Open the source page to review it.'}</p>
        <p className="university-discovery-query"><GraduationCap size={14}/>{hit.matchedQuery}</p>
      </Card>)}</div>}
      <p className="university-discovery-caution"><ShieldCheck size={15}/> Search provider snippets are not evidence of accreditation, fees, eligibility, deadlines or admission requirements. Confirm claims on an official institution page before making a decision.</p>
    </section>}
  </main>;
}
