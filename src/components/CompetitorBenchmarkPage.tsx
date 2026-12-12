import { useMemo, useState, type FormEvent } from 'react';
import { ArrowUpRight, CheckCircle2, CircleHelp, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { usePageMetadata } from '../lib/seo';
import { BENCHMARK_AS_OF, benchmarkSources, competitorProfiles, integrationReadiness, proofPathStatus } from '../data/competitorBenchmark';
import './competitor-benchmark.css';

type Segment = 'all' | 'student' | 'agency' | 'institution' | 'infrastructure';

export function estimateScenario(students: number, hoursPerStudent: number, expectedReductionPercent: number, hourlyValue: number) {
  const safe = (value: number) => Number.isFinite(value) ? value : 0;
  const hours = Math.max(0, safe(students)) * Math.max(0, safe(hoursPerStudent)) * Math.min(100, Math.max(0, safe(expectedReductionPercent))) / 100;
  return { hoursSaved: hours, estimatedValue: hours * Math.max(0, safe(hourlyValue)) };
}

function ScenarioCalculator() {
  const [students, setStudents] = useState(12);
  const [hoursPerStudent, setHoursPerStudent] = useState(2);
  const [reduction, setReduction] = useState(15);
  const [hourlyValue, setHourlyValue] = useState(500);
  const result = estimateScenario(students, hoursPerStudent, reduction, hourlyValue);
  const number = new Intl.NumberFormat('en-BD', { maximumFractionDigits: 1 });
  return <section className="benchmark-scenario" aria-labelledby="benchmark-scenario-title">
    <div className="benchmark-section-heading"><span className="atlas-public-eyebrow">ASSUMPTION-BASED SCENARIO</span><h2 id="benchmark-scenario-title">Model a workflow hypothesis.</h2><p>Use your own inputs to estimate a possible time value. This is not measured ProofPath performance, a savings promise or a pricing proposal.</p></div>
    <div className="benchmark-scenario-grid">
      <div className="benchmark-scenario-inputs">
        <label>Students managed per month<input type="number" min="0" max="10000" value={students} onChange={event => setStudents(Number(event.target.value))}/></label>
        <label>Current admin hours per student<input type="number" min="0" max="1000" step="0.25" value={hoursPerStudent} onChange={event => setHoursPerStudent(Number(event.target.value))}/></label>
        <label>Expected time reduction (%)<input type="number" min="0" max="100" value={reduction} onChange={event => setReduction(Number(event.target.value))}/></label>
        <label>Hourly staff value (BDT)<input type="number" min="0" max="10000000" value={hourlyValue} onChange={event => setHourlyValue(Number(event.target.value))}/></label>
      </div>
      <div className="benchmark-scenario-result" aria-live="polite"><span>ILLUSTRATIVE MONTHLY SCENARIO</span><strong>{number.format(result.hoursSaved)}<small> hours</small></strong><p>Potential time released by the entered assumption.</p><strong className="benchmark-scenario-money">BDT {number.format(result.estimatedValue)}</strong><p>Estimated staff time value using your hourly input. No subscription or implementation cost is included.</p></div>
    </div>
  </section>;
}

function PilotInquiry() {
  const [form, setForm] = useState({ name: '', email: '', organization: '', role: '', subject: 'Discuss a ProofPath workflow pilot', message: '' });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      await api('/commercial/inquiries', { method: 'POST', body: JSON.stringify({ ...form, audience: 'agency', privacyAcknowledged: true }) });
      setNotice('Your enquiry is stored for manual review. No email or meeting invitation was sent.');
      setForm({ name: '', email: '', organization: '', role: '', subject: 'Discuss a ProofPath workflow pilot', message: '' });
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The enquiry could not be submitted. Please try again.'); }
    finally { setBusy(false); }
  }
  return <form className="benchmark-inquiry-form" onSubmit={submit}>
    <div className="benchmark-inquiry-fields">
      <label>Name<input autoComplete="name" required minLength={2} maxLength={120} value={form.name} onChange={event => setForm({ ...form, name: event.target.value })}/></label>
      <label>Email<input type="email" autoComplete="email" required maxLength={254} value={form.email} onChange={event => setForm({ ...form, email: event.target.value })}/></label>
      <label>Organization <span>(optional)</span><input maxLength={180} value={form.organization} onChange={event => setForm({ ...form, organization: event.target.value })}/></label>
      <label>Role <span>(optional)</span><input maxLength={120} value={form.role} onChange={event => setForm({ ...form, role: event.target.value })}/></label>
    </div>
    <label>What would you like to evaluate?<textarea required minLength={20} maxLength={2000} rows={4} value={form.message} onChange={event => setForm({ ...form, message: event.target.value })}/></label>
    <label className="benchmark-inquiry-consent"><input required type="checkbox"/><span>I understand my contact details and enquiry will be stored for manual review. I will not include credentials or sensitive student records.</span></label>
    {error && <p className="benchmark-form-error" role="alert">{error}</p>}{notice && <p className="benchmark-form-notice" role="status">{notice}</p>}
    <button className="atlas-public-cta" type="submit" disabled={busy}>{busy ? 'Submitting…' : 'Send pilot enquiry'} <ArrowUpRight size={14}/></button>
  </form>;
}

export function CompetitorBenchmarkPage() {
  usePageMetadata('Education intelligence benchmark', 'A source-linked comparison of public education discovery, counselling and application workflows, with ProofPath implementation status.');
  const [segment, setSegment] = useState<Segment>('all');
  const [query, setQuery] = useState('');
  const visibleCompetitors = useMemo(() => competitorProfiles.filter(item => (segment === 'all' || item.segments.includes(segment)) && `${item.name} ${item.focus} ${item.capabilities.join(' ')}`.toLowerCase().includes(query.trim().toLowerCase())), [segment, query]);
  const sourceById = new Map(benchmarkSources.map(source => [source.id, source]));
  const segments: Array<[Segment, string]> = [['all', 'All areas'], ['student', 'Student'], ['agency', 'Agency'], ['institution', 'Institution'], ['infrastructure', 'Application infrastructure']];

  return <main className="benchmark-page">
    <section className="benchmark-hero"><span className="atlas-public-eyebrow">PUBLIC PRODUCT RESEARCH · UPDATED {BENCHMARK_AS_OF}</span><h1>Compete on clarity,<br/><em>not catalogue size.</em></h1><p>How public education products describe discovery, counselling, agency operations and application infrastructure—and where ProofPath can earn a distinct role through evidence, provenance and a student-owned workflow.</p><div className="benchmark-hero-note"><ShieldCheck size={17}/><span>Evidence-linked · vendor claims labelled · no partnerships implied</span></div></section>

    <section className="benchmark-methodology" aria-labelledby="benchmark-method-title"><div><span className="atlas-public-eyebrow">METHOD</span><h2 id="benchmark-method-title">A careful comparison with visible limits.</h2></div><p>This review uses the listed organizations’ public product and support pages, accessed on {BENCHMARK_AS_OF}. Capability statements are vendor descriptions, not independent verification. Strategic responses are ProofPath product inferences. No competitor was mystery-shopped; independent review sentiment and comparative quality scores are intentionally omitted.</p><div className="benchmark-method-tags"><span>Official public pages</span><span>Vendor claims disclosed</span><span>No quality ranking</span><span>Accessed {BENCHMARK_AS_OF}</span></div></section>

    <section className="benchmark-competitors" aria-labelledby="benchmark-landscape-title"><div className="benchmark-section-heading"><span className="atlas-public-eyebrow">LANDSCAPE</span><h2 id="benchmark-landscape-title">Different products solve different parts.</h2><p>Filter by the audience or workflow. The list is not a rank order.</p></div>
      <div className="benchmark-controls"><label className="benchmark-search">Search organizations or capabilities<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Try “counselling” or “tracking”"/></label><div className="benchmark-filters" role="group" aria-label="Filter competitor category">{segments.map(([value, label]) => <button type="button" key={value} aria-pressed={segment === value} onClick={() => setSegment(value)}>{label}</button>)}</div></div>
      <div className="benchmark-grid">{visibleCompetitors.map(item => <article className="benchmark-card" key={item.name}><div className="benchmark-card-top"><span>{item.segments.join(' · ')}</span><CircleHelp size={17} aria-hidden="true"/></div><h3>{item.name}</h3><p className="benchmark-focus">{item.focus}</p><h4>Publicly described capabilities</h4><ul>{item.capabilities.map(capability => <li key={capability}>{capability}</li>)}</ul><div className="benchmark-response"><span>ProofPath response · product inference</span><p>{item.response}</p></div><div className="benchmark-card-sources"><strong>Evidence</strong>{item.evidence.map(id => { const source = sourceById.get(id); return source ? <a key={id} href={source.url} target="_blank" rel="noreferrer">{source.publisher}: {source.title} <ArrowUpRight size={12}/></a> : null; })}</div></article>)}</div>
      {visibleCompetitors.length === 0 && <p className="benchmark-empty" role="status">No organizations match this filter. Try another term or category.</p>}
    </section>

    <section className="benchmark-proofpath" aria-labelledby="benchmark-status-title"><div className="benchmark-section-heading"><span className="atlas-public-eyebrow">PROOFPATH SOURCE STATUS</span><h2 id="benchmark-status-title">Show what exists and what is missing.</h2><p>Statuses are based on the inspected local checkout at V29 merge <code>b335744a</code>, not a live deployment. “Implemented” does not mean externally verified.</p></div><div className="benchmark-status-list">{proofPathStatus.map(item => <article key={item.area}><div><h3>{item.area}</h3><span className={`benchmark-status benchmark-status-${item.status.toLowerCase().replaceAll(/[^a-z]+/g, '-')}`}>{item.status}</span></div><p>{item.evidence}</p></article>)}</div></section>

    <section className="benchmark-readiness" aria-labelledby="benchmark-readiness-title"><div className="benchmark-section-heading"><span className="atlas-public-eyebrow">INTEGRATION READINESS</span><h2 id="benchmark-readiness-title">A local adapter is not a live service.</h2></div><div className="benchmark-readiness-grid">{integrationReadiness.map(item => <article key={item.system}><span>{item.status}</span><h3>{item.system}</h3><p>{item.boundary}</p></article>)}</div></section>

    <ScenarioCalculator/>

    <section className="benchmark-roadmap" aria-labelledby="benchmark-roadmap-title"><span className="atlas-public-eyebrow">PRODUCT RESPONSE</span><h2 id="benchmark-roadmap-title">Earn trust one verified decision at a time.</h2><div className="benchmark-roadmap-grid"><article><b>01 · EVIDENCE</b><p>Make source, capture date, field confidence, conflicts and freshness easy to inspect.</p></article><article><b>02 · DECISION</b><p>Explain satisfied, missing and unknown criteria without opaque admission predictions.</p></article><article><b>03 · JOURNEY</b><p>Connect shortlist, cost assumptions, tasks and external application status in one student-controlled plan.</p></article><article><b>04 · NETWORK</b><p>Build agency and institution collaboration only with server-enforced tenancy, explicit consent and privacy review.</p></article></div></section>

    <section className="benchmark-register" aria-labelledby="benchmark-register-title"><div className="benchmark-section-heading"><span className="atlas-public-eyebrow">EVIDENCE REGISTER</span><h2 id="benchmark-register-title">Open every source.</h2><p>Each row identifies the publisher, source type, access date, supported statement and limitation. Evidence is linked to the relevant organization above.</p></div><div className="benchmark-register-table-wrap"><table><thead><tr><th>Publisher and source</th><th>Source type</th><th>Accessed</th><th>Supports</th><th>Limitation</th></tr></thead><tbody>{benchmarkSources.map(source => <tr key={source.id}><th scope="row"><a href={source.url} target="_blank" rel="noreferrer">{source.publisher} · {source.title} <ArrowUpRight size={12}/></a><small>{source.url}</small></th><td>{source.type}</td><td>{source.accessed}</td><td>{source.supports}</td><td>{source.limitation}</td></tr>)}</tbody></table></div></section>

    <section className="benchmark-inquiry" aria-labelledby="benchmark-inquiry-title"><div><span className="atlas-public-eyebrow">PILOT DISCUSSION</span><h2 id="benchmark-inquiry-title">Tell us which workflow matters.</h2><p>This form uses the existing protected, rate-limited enquiry endpoint. Submissions are stored for manual review; no email, calendar event or pilot access is triggered.</p><p className="benchmark-inquiry-boundary"><CheckCircle2 size={16}/> Do not submit credentials or sensitive student information.</p></div><PilotInquiry/></section>
  </main>;
}

export default CompetitorBenchmarkPage;
