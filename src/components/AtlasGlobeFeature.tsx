import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, ExternalLink, Globe2, MapPin, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { parseVerifiedUniversityLocations, type VerifiedUniversityLocation } from '../lib/globeLocations';
import './atlas-globe-feature.css';

type PublishedUniversity = { id: string; official_name?: string; name?: string; country_code?: string; city?: string | null; verification_status?: string };
type PublishedUniversityPage = { universities?: PublishedUniversity[]; total?: number };
const OrbitalAtlas = lazy(() => import('./OrbitalAtlas'));

export function AtlasGlobeFeature() {
  const [universities, setUniversities] = useState<PublishedUniversity[]>([]);
  const [locations, setLocations] = useState<VerifiedUniversityLocation[]>([]);
  const [catalogueTotal, setCatalogueTotal] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [country, setCountry] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void api<PublishedUniversityPage>('/education/universities?limit=100&sort=name')
      .then((page) => {
        if (!active) return;
        const rows = Array.isArray(page.universities) ? page.universities : [];
        setUniversities(rows.filter((row) => typeof row.id === 'string' && (row.official_name || row.name)));
        setCatalogueTotal(typeof page.total === 'number' && Number.isFinite(page.total) ? page.total : rows.length);
        setLocations(parseVerifiedUniversityLocations(page));
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'The published university catalogue is unavailable.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const countries = useMemo(() => [...new Set(universities.map((row) => row.country_code?.toUpperCase()).filter((value): value is string => Boolean(value)))].sort(), [universities]);
  const visible = useMemo(() => universities.filter((row) => {
    const text = `${row.official_name ?? row.name ?? ''} ${row.country_code ?? ''} ${row.city ?? ''}`.toLocaleLowerCase();
    return text.includes(query.trim().toLocaleLowerCase()) && (!country || row.country_code?.toUpperCase() === country);
  }).slice(0, 30), [universities, query, country]);
  const selected = universities.find((row) => row.id === selectedId);
  const selectedLocation = locations.find((location) => location.id === selectedId);
  const directoryParams = new URLSearchParams();
  if (query.trim()) directoryParams.set('q', query.trim());
  if (country) directoryParams.set('country', country);
  const directoryUrl = `/universities${directoryParams.size ? `?${directoryParams.toString()}` : ''}`;

  return (
    <section className="atlas-globe-feature" aria-labelledby="atlas-globe-title">
      <div className="atlas-globe-copy">
        <span className="atlas-public-eyebrow">PUBLISHED CATALOGUE · SOURCE-LED LOCATIONS</span>
        <h2 id="atlas-globe-title">Explore the world with <em>context.</em></h2>
        <p>Browse published universities and their available details. A globe marker appears only when the catalogue supplies reviewed coordinates with an official source and verification date.</p>
        <Link className="atlas-globe-link" to={directoryUrl}>Open the full university directory <ArrowUpRight size={15} aria-hidden="true" /></Link>
        <div className="atlas-globe-catalogue" aria-label="Published university catalogue preview">
          <div className="atlas-globe-catalogue-heading">
            <div><span className="atlas-globe-kicker">PUBLISHED UNIVERSITIES</span><strong>{loading ? 'Loading…' : error ? 'Unavailable' : catalogueTotal}</strong></div>
            {!loading && !error && <span className="atlas-globe-count">{universities.length} loaded · up to 100</span>}
          </div>
          <label className="atlas-globe-search"><Search size={15} aria-hidden="true"/><span className="sr-only">Search universities by name, city or country</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, city or country" /></label>
          <label className="atlas-globe-country"><span>Country</span><select value={country} onChange={(event) => setCountry(event.target.value)}><option value="">All countries</option>{countries.map((code) => <option value={code} key={code}>{code}</option>)}</select></label>
          {error ? <p className="atlas-globe-state" role="status">{error}</p> : loading ? <p className="atlas-globe-state" role="status">Loading published catalogue records…</p> : visible.length ? (
            <ul className="atlas-globe-university-list">
              {visible.map((university) => {
                const name = university.official_name ?? university.name ?? 'University';
                const mapped = locations.some((location) => location.id === university.id);
                return <li key={university.id}><button type="button" className={selectedId === university.id ? 'is-selected' : ''} onClick={() => setSelectedId(university.id)} aria-pressed={selectedId === university.id}>
                  <span className="atlas-globe-university-icon"><MapPin size={14} aria-hidden="true"/></span><span className="atlas-globe-university-name"><b>{name}</b><small>{[university.city, university.country_code].filter(Boolean).join(' · ') || 'Location details not listed'}</small></span><span className="atlas-globe-marker-status">{mapped ? 'Mapped' : 'Directory'}</span>
                </button></li>;
              })}
            </ul>
          ) : <p className="atlas-globe-state">{universities.length ? 'No published university matches those filters.' : 'No published university records are available yet.'}</p>}
          {universities.length > visible.length && <Link className="atlas-globe-more" to={directoryUrl}>View full directory results <ArrowUpRight size={14}/></Link>}
        </div>
      </div>
      <figure className="atlas-public-globe-figure">
        <div className="atlas-public-globe-stage" data-webgl-fallback="true">
          <div className="atlas-public-globe-fallback" aria-hidden="true">
            <div className="atlas-public-globe-sphere"><span /><span /><span /></div>
            <i className="atlas-public-globe-orbit atlas-public-globe-orbit-a" />
            <i className="atlas-public-globe-orbit atlas-public-globe-orbit-b" />
          </div>
          <Suspense fallback={null}><OrbitalAtlas locations={locations} selectedId={selectedId} onSelect={setSelectedId} onHover={(id) => { if (id) setSelectedId(id); }} /></Suspense>
        </div>
        <figcaption><Globe2 size={14} aria-hidden="true" />{locations.length ? `${locations.length} universities with verified coordinate evidence` : 'Conceptual globe · no verified coordinates in the current catalogue response'}</figcaption>
        {selected && <div className="atlas-globe-selected" aria-live="polite"><span><MapPin size={15} aria-hidden="true"/>{selected.official_name ?? selected.name}{selected.city ? ` · ${selected.city}` : ''}{selected.country_code ? `, ${selected.country_code}` : ''}</span><Link to={`/universities/${encodeURIComponent(selected.id)}`}>View published profile <ArrowUpRight size={14}/></Link>{selectedLocation && <a href={selectedLocation.officialSourceUrl} target="_blank" rel="noreferrer">Coordinate evidence <ExternalLink size={13}/><span className="sr-only"> (opens in a new tab)</span></a>}</div>}
      </figure>
    </section>
  );
}
