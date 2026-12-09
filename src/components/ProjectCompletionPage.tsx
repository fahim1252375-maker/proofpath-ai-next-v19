import { useEffect, useState } from 'react';
import { Activity, CheckCircle2, CircleAlert, Clock3, Database, Gauge, RefreshCw, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { Button, Card, Eyebrow, StatePanel } from './ui';

export type Status = 'IMPLEMENTED' | 'PARTIALLY_IMPLEMENTED' | 'PENDING_HUMAN_REVIEW' | 'BLOCKED' | 'NOT_CONFIGURED' | 'NOT_TESTED' | 'VERIFIED';
export type Item = { key: string; label: string; status: Status; evidence: string; nextAction?: string };
export type Snapshot = {
  source: string;
  generatedAtUtc: string;
  overall: { label: string; explanation: string };
  catalogue: { label: string; value: number; status: Status; meaning: string }[];
  lifecycle: { candidate: number; verified: number; import_ready: number; approved: number; published: number };
  features: Item[];
  technical: Item[];
  journeys: Item[];
  providers: Item[];
};

const statusLabel = (status: Status) => status.replaceAll('_', ' ').toLowerCase().replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
const statusIcon = (status: Status) => status === 'VERIFIED' || status === 'IMPLEMENTED' ? <CheckCircle2 size={14} /> : status === 'BLOCKED' ? <CircleAlert size={14} /> : <Clock3 size={14} />;

function StatusPill({ status }: { status: Status }) {
  return <span className={`completion-status completion-status-${status.toLowerCase()}`}>{statusIcon(status)}{statusLabel(status)}</span>;
}

function ItemList({ title, items }: { title: string; items: Item[] }) {
  return <Card className="completion-item-card"><div className="card-heading"><div><Eyebrow>{title}</Eyebrow><h2>{items.length} tracked areas</h2></div><Activity size={17} /></div><div className="completion-item-list">{items.map((item) => <article key={item.key} className="completion-item"><div className="completion-item-heading"><h3>{item.label}</h3><StatusPill status={item.status} /></div><p>{item.evidence}</p>{item.nextAction && <small><b>Next:</b> {item.nextAction}</small>}</article>)}</div></Card>;
}

export function CompletionDashboard({ data, offline = false }: { data: Snapshot; offline?: boolean }) {
  return <main className="page-content completion-page">
    {offline && <div className="completion-offline-banner" role="status"><b>OFFLINE SNAPSHOT — NOT LIVE DATABASE DATA</b><span>Read-only development preview from the verified repository summary. No authentication, API or database session is used.</span></div>}
    <div className="page-heading completion-heading"><div><Eyebrow>{offline ? 'DEVELOPMENT PREVIEW · PROJECT STATUS' : 'ADMINISTRATION · PROJECT STATUS'}</Eyebrow><h1>ProofPath completion dashboard</h1><p>One honest view of implemented product capability, evidence, human-review work and operational gates. Counts are not interchangeable and no completion percentage is fabricated.</p></div>{!offline && <Button variant="secondary" onClick={() => window.location.reload()}><RefreshCw size={14} /> Refresh</Button>}</div>
    <Card className="completion-hero"><div><Eyebrow>OVERALL STATUS</Eyebrow><h2>{data.overall.label}</h2><p>{data.overall.explanation}</p><small>Last verified snapshot: {new Date(data.generatedAtUtc).toLocaleString()} · source: {data.source}</small></div><span className="completion-hero-mark"><Gauge size={28} /></span></Card>
    <section className="completion-section"><div className="completion-section-title"><div><Eyebrow>CATALOGUE SNAPSHOT</Eyebrow><h2>Evidence-backed records and review gates</h2></div><ShieldCheck size={19} /></div><div className="completion-count-grid">{data.catalogue.map((entry) => <Card key={entry.label} className="completion-count"><span>{entry.label}</span><strong>{entry.value}</strong><StatusPill status={entry.status} /><small>{entry.meaning}</small></Card>)}</div><Card className="completion-lifecycle"><div className="card-heading"><div><Eyebrow>LIFECYCLE</Eyebrow><h2>Transitions remain separate</h2></div><Database size={17} /></div><div className="completion-lifecycle-track">{([['candidate', 'Candidate'], ['verified', 'Verified'], ['import_ready', 'Import-ready'], ['approved', 'Approved'], ['published', 'Published']] as const).map(([key, label]) => <div key={key}><strong>{data.lifecycle[key]}</strong><span>{label}</span></div>)}</div><p>Human review, source hashes, Bangladesh evidence and explicit authorization are required at each gate. Import-ready never implies approval or publication.</p></Card></section>
    <section className="completion-grid"><ItemList title="PRODUCT CAPABILITY" items={data.features} /><ItemList title="TECHNICAL VERIFICATION" items={data.technical} /><ItemList title="STUDENT JOURNEY" items={data.journeys} /><ItemList title="PROVIDER CONFIGURATION" items={data.providers} /></section>
  </main>;
}

export function ProjectCompletionPage() {
  const [data, setData] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try { setData(await api<Snapshot>('/admin/completion')); setError(''); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load the completion snapshot.'); }
    finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);
  if (loading) return <main className="page-content completion-page"><StatePanel tone="loading" title="Loading completion dashboard" text="Reading the latest verified repository snapshot…" /></main>;
  if (error || !data) return <main className="page-content completion-page"><StatePanel tone="error" title="Completion dashboard unavailable" text={error || 'No completion snapshot was returned.'} action={<Button variant="secondary" onClick={() => void load()}><RefreshCw size={14} /> Retry</Button>} /></main>;
  return <CompletionDashboard data={data} />;
}
