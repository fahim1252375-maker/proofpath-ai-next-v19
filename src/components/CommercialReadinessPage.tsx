import { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, CircleHelp, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePageMetadata } from '../lib/seo';
import { commercialReadinessItems, readinessStatuses, type ReadinessGroup } from './commercialReadiness';
import './commercial-readiness.css';
import './commercial-readiness-details.css';

const groups: ReadonlyArray<{ id: ReadinessGroup; title: string; summary: string }> = [
  { id: 'operational', title: 'Operational and verified now', summary: 'Core workflows in this source checkout have implementation or local test evidence. Availability still depends on the active deployment and its data.' },
  { id: 'activation', title: 'Ready for activation', summary: 'The local integration path exists, but it remains inactive until required credentials, provider setup or human confirmation are completed.' },
  { id: 'future', title: 'Future commercial capabilities', summary: 'Premium previews explain the intended value and the work still required. They do not imply a live service, customer, partnership or purchase.' },
];

export function CommercialReadinessPage() {
  const [audience, setAudience] = useState('all');
  const [status, setStatus] = useState('all');
  const [query, setQuery] = useState('');
  usePageMetadata('Product readiness and roadmap', 'See what ProofPath can do locally, what needs activation, and which capabilities remain future previews.');
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return commercialReadinessItems.filter(item =>
      (audience === 'all' || item.audience === audience)
      && (status === 'all' || item.statuses.includes(status as typeof item.statuses[number]))
      && (!term || `${item.name} ${item.audience} ${item.purpose} ${item.available} ${item.remaining}`.toLowerCase().includes(term)),
    );
  }, [audience, query, status]);

  return <main className="commercial-readiness">
    <header className="readiness-hero">
      <span className="readiness-eyebrow">PROOFPATH · PRODUCT READINESS</span>
      <h1>Know what is ready.<br/><em>See what comes next.</em></h1>
      <p>Explore current workflows, activation requirements and future product ideas with their limits in view.</p>
      <div className="readiness-hero-note" role="note"><ShieldCheck size={17}/><span>Status reflects this source checkout and recorded local evidence. It does not confirm a production deployment or live provider.</span></div>
      <div className="readiness-hero-links"><Link to="/pricing">View proposed plans <ArrowRight size={14}/></Link><Link to="/product">Explore the product <ArrowUpRight size={14}/></Link></div>
      <div className="readiness-orbit" aria-hidden="true"><span/><i/><b/><div/></div>
    </header>

    <section className="readiness-categories" aria-label="Capability readiness categories">
      {groups.map(group => {
        const count = commercialReadinessItems.filter(item => item.group === group.id).length;
        return <article className={`readiness-category readiness-category-${group.id}`} key={group.id}>
          <span>{String(count).padStart(2, '0')} CAPABILITIES</span>
          <h2>{group.title}</h2>
          <p>{group.summary}</p>
        </article>;
      })}
    </section>

    <section className="readiness-explorer" aria-labelledby="readiness-list-title">
      <div className="readiness-explorer-heading">
        <div><span className="readiness-eyebrow">FEATURE READINESS REGISTRY</span><h2 id="readiness-list-title">Explore capabilities</h2></div>
        <span className="readiness-result-count" aria-live="polite">{filtered.length} of {commercialReadinessItems.length} shown</span>
      </div>
      <div className="readiness-filters">
        <label>Search capabilities<input value={query} onChange={event => setQuery(event.target.value)} placeholder="Try “documents” or “agency”" type="search"/></label>
        <label>Audience<select value={audience} onChange={event => setAudience(event.target.value)}><option value="all">All audiences</option><option>Student</option><option>Agency</option><option>Institution</option><option>Cross-role</option></select></label>
        <label>Status<select value={status} onChange={event => setStatus(event.target.value)}><option value="all">All statuses</option>{readinessStatuses.map(value => <option key={value}>{value}</option>)}</select></label>
      </div>
      {filtered.length ? <div className="readiness-grid">{filtered.map(item => <article className="readiness-card" key={item.id}>
        <div className="readiness-card-top"><span className="readiness-audience">{item.audience}</span>{item.illustrative && <span className="readiness-preview-label">Illustrative Preview</span>}</div>
        <h3>{item.name}</h3>
        <div className="readiness-status-list" aria-label={`Status for ${item.name}`}>{item.statuses.map(value => <span className={`readiness-status readiness-status-${value.toLowerCase().replace(/[^a-z]+/g, '-')}`} key={value}>{value}</span>)}</div>
        <p className="readiness-purpose">{item.purpose}</p>
        <details className="readiness-card-details"><summary>View readiness details</summary><dl>
          <div><dt>Available now</dt><dd>{item.available}</dd></div>
          <div><dt>Still needed</dt><dd>{item.remaining}</dd></div>
          <div><dt>Paid infrastructure</dt><dd>{item.paidInfrastructure}</dd></div>
          <div><dt>Owner action</dt><dd>{item.ownerApproval}</dd></div>
        </dl></details>
      </article>)}</div> : <div className="readiness-empty" role="status"><CircleHelp size={20}/><h3>No matching capabilities</h3><p>Change the audience, status or search words to see other items.</p><button type="button" onClick={() => { setAudience('all'); setStatus('all'); setQuery(''); }}>Clear filters</button></div>}
    </section>
    <aside className="readiness-footer-note"><ShieldCheck size={16}/><p>No sample university, scholarship, customer, partnership, pricing, or success data is presented here. Catalogue publication and commercial activation remain behind their existing review controls.</p></aside>
  </main>;
}
