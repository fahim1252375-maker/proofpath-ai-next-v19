import { useEffect, useMemo, useState } from 'react';
import { CheckCheck, ExternalLink, FileCheck2, RefreshCw, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../auth';
import { Button, Card, Eyebrow, StatePanel } from './ui';
import './bulk-evidence-review.css';

type Group = 'education' | 'scholarship';
type Source = {
  id: string;
  url: string;
  title: string;
  record_title: string | null;
  official_organization: string | null;
  source_type: string;
  freshness_status: string;
  field_evidence: Array<{ field_name: string; field_value: string; verification_status: string }>;
};
type CandidateSource = { group: Group; source: Source };
type Field = { field_name: string; field_value: string; verification_status: string; input_required: boolean };
type ReviewDecision = '' | 'APPROVE_CLAIM' | 'REQUEST_MORE_EVIDENCE' | 'REJECT_CLAIM';
type Snapshot = { fileName: string; mediaType: string; base64: string; sha256: string };
const sourceKey = (row: CandidateSource) => `${row.group}:${row.source.id}`;

async function makeSnapshot(file: File): Promise<Snapshot> {
  if (!file.size || file.size > 1024 * 1024) throw new Error('The exact source snapshot must be no larger than 1 MiB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const sha256 = Array.from(new Uint8Array(digest)).map((value) => value.toString(16).padStart(2, '0')).join('');
  const extension = file.name.toLowerCase().split('.').pop() ?? '';
  const mediaTypes: Record<string, string> = { html: 'text/html', htm: 'text/html', xhtml: 'application/xhtml+xml', txt: 'text/plain', pdf: 'application/pdf', json: 'application/json' };
  const mediaType = ['text/html', 'application/xhtml+xml', 'text/plain', 'application/pdf', 'application/json'].includes(file.type) ? file.type : mediaTypes[extension];
  if (!mediaType) throw new Error('Use an HTML, XHTML, text, JSON, or PDF snapshot.');
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 32768) binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 32768, bytes.length)));
  return { fileName: file.name, mediaType, base64: btoa(binary), sha256 };
}

export function BulkEvidenceReviewPanel({ onComplete }: { onComplete: () => void }) {
  const { user } = useAuth();
  const [rows, setRows] = useState<CandidateSource[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [fieldSets, setFieldSets] = useState<Record<string, Field[]>>({});
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<'all' | Group>('all');
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [notes, setNotes] = useState('');
  const [fieldRationale, setFieldRationale] = useState('');
  const [fieldDecisions, setFieldDecisions] = useState<Record<string, ReviewDecision>>({});
  const [nextReviewAt, setNextReviewAt] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [progress, setProgress] = useState('');
  const [snapshotHash, setSnapshotHash] = useState('');

  async function load(offset = 0, append = false) {
    if (append) setLoadingMore(true); else setLoading(true);
    try {
      const result = await api<{ education: Source[]; scholarships: Source[]; pagination: { limit: number; hasMore: boolean } }>(`/admin/catalogue/source-review?limit=100&offset=${offset}`);
      const incoming = [...result.education.map((source) => ({ group: 'education' as const, source })), ...result.scholarships.map((source) => ({ group: 'scholarship' as const, source }))];
      setRows((current) => append ? [...current, ...incoming.filter((item) => !current.some((old) => sourceKey(old) === sourceKey(item)))] : incoming);
      setNextOffset(result.pagination.hasMore ? offset + result.pagination.limit : null);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The evidence review queue could not be loaded.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }
  useEffect(() => { if (user?.role === 'admin') void load(); else setLoading(false); }, [user?.role]);

  const selected = useMemo(() => selectedKeys.map((key) => rows.find((row) => sourceKey(row) === key)).filter((row): row is CandidateSource => Boolean(row)), [rows, selectedKeys]);
  const selectedUrl = selected[0]?.source.url ?? '';
  const visible = rows.filter(({ group: rowGroup, source }) => (group === 'all' || rowGroup === group) && (!query || [source.record_title, source.title, source.url, source.official_organization].some((value) => value?.toLowerCase().includes(query.toLowerCase()))));

  useEffect(() => {
    let current = true;
    const missing = selected.filter((row) => !fieldSets[sourceKey(row)]);
    if (!missing.length) return () => { current = false; };
    void Promise.all(missing.map(async (row) => {
      const result = await api<{ fields: Field[] }>(`/admin/catalogue/source-review/${row.group}/${row.source.id}/fields`);
      return [sourceKey(row), result.fields] as const;
    })).then((entries) => { if (current) setFieldSets((previous) => ({ ...previous, ...Object.fromEntries(entries) })); })
      .catch((cause) => { if (current) setError(cause instanceof Error ? cause.message : 'Could not inspect the selected candidates’ field evidence.'); });
    return () => { current = false; };
  }, [selectedKeys, rows]);

  const commonFields = useMemo(() => {
    if (!selected.length || selected.some((row) => !fieldSets[sourceKey(row)])) return [];
    const first = fieldSets[sourceKey(selected[0])] ?? [];
    return first.filter((field) => !field.input_required && field.field_value.trim().length > 0 && selected.every((row) => (fieldSets[sourceKey(row)] ?? []).some((other) => other.field_name === field.field_name && !other.input_required && other.field_value === field.field_value)));
  }, [selected, fieldSets]);

  function toggle(row: CandidateSource, checked: boolean) {
    setError(''); setNotice(''); setSnapshotHash('');
    if (checked && selected.length) {
      const first = selected[0];
      if (first.group !== row.group || first.source.url !== row.source.url) { setError('Bulk review requires one catalogue type and one exact source URL.'); return; }
    }
    if ((checked && !selected.length) || (!checked && selected.length === 1)) setFile(null);
    setSelectedKeys((current) => checked ? current.includes(sourceKey(row)) ? current : [...current, sourceKey(row)] : current.filter((key) => key !== sourceKey(row)));
  }

  function selectSameSource() {
    const first = selected[0];
    if (!first) return;
    const matching = visible.filter((row) => row.group === first.group && row.source.url === first.source.url).map(sourceKey);
    setSelectedKeys((current) => [...new Set([...current, ...matching])]);
  }

  async function submit() {
    if (!selected.length || !file) return;
    if (notes.trim().length < 5) { setError('Add a source review rationale of at least 5 characters.'); return; }
    const chosenFields = commonFields.filter((field) => fieldDecisions[field.field_name]);
    if (chosenFields.length && fieldRationale.trim().length < 5) { setError('Add the human rationale that supports the selected field decisions.'); return; }
    setBusy(true); setError(''); setNotice(''); setProgress('Checking snapshot bytes and SHA-256…');
    try {
      const snapshot = await makeSnapshot(file);
      setSnapshotHash(snapshot.sha256);
      let completed = 0;
      const failures: string[] = [];
      for (const row of selected) {
        setProgress(`Saving reviewed evidence ${completed + 1} of ${selected.length}: ${row.source.record_title || row.source.title}`);
        try {
          await api(`/admin/catalogue/source-review/${row.group}/${row.source.id}`, {
            method: 'PATCH',
            body: JSON.stringify({
              decision: 'verified',
              notes: notes.trim(),
              nextReviewAt: nextReviewAt ? new Date(`${nextReviewAt}T12:00:00.000Z`).toISOString() : null,
              snapshot,
              // The server resolves populated record fields itself and rejects
              // client-supplied replacements. Bulk fields deliberately exclude
              // supplemental claims, which need a separately entered value.
              fieldDecisions: chosenFields.map((field) => ({ fieldName: field.field_name, decisionType: fieldDecisions[field.field_name], rationale: fieldRationale.trim() })),
            }),
          });
          completed += 1;
          setSelectedKeys((current) => current.filter((key) => key !== sourceKey(row)));
        } catch (cause) {
          failures.push(`${row.source.record_title || row.source.title}: ${cause instanceof Error ? cause.message : 'review failed'}`);
          break;
        }
      }
      if (failures.length) {
        setError(`Saved ${completed} of ${selected.length} source reviews. Processing stopped at the first failure: ${failures[0]}. Remaining candidates are still selected for inspection.`);
      } else {
        setNotice(`Saved ${completed} source snapshots. SHA-256 ${snapshot.sha256}. ${chosenFields.length} matching field decision${chosenFields.length === 1 ? '' : 's'} were recorded separately for each candidate in the reviewer ledger and audit history.`);
        setNotes(''); setFieldRationale(''); setFieldDecisions({}); setFile(null); setSnapshotHash('');
        await load(); onComplete();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save bulk evidence review.');
    } finally {
      setBusy(false); setProgress('');
    }
  }

  if (user?.role !== 'admin') return <Card><StatePanel tone="error" title="Administrator access required" text="Bulk evidence review is available only to authenticated catalogue administrators."/></Card>;

  return <Card className="bulk-evidence-review">
    <div className="card-heading"><div><Eyebrow>ADMIN · BATCH EVIDENCE REVIEW</Eyebrow><h2>Review records sharing one official source</h2></div><FileCheck2 size={18}/></div>
    <p className="bulk-evidence-intro">Select candidate records already linked to the same exact source URL. The workflow stores a hash-verified snapshot and makes one authenticated, audited review request per record. It does not import or publish records.</p>
    {error && <p className="bulk-evidence-error" role="alert">{error}</p>}{notice && <p className="bulk-evidence-notice" role="status">{notice}</p>}{progress && <p className="bulk-evidence-progress" role="status">{progress}</p>}
    <div className="bulk-evidence-filters"><label className="field"><span>Find candidate or source</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Candidate, provider, title, URL"/></label><label className="field"><span>Catalogue</span><select value={group} onChange={(event) => setGroup(event.target.value as typeof group)}><option value="all">All catalogues</option><option value="education">Universities and programmes</option><option value="scholarship">Scholarships</option></select></label><Button type="button" variant="secondary" disabled={loading||busy} onClick={() => void load()}><RefreshCw size={14}/> Refresh</Button></div>
    {loading ? <StatePanel tone="loading" title="Loading review queue" text="Reading source-linked catalogue candidates…"/> : <>
      <div className="bulk-evidence-list" role="region" aria-label="Source-linked candidates">
        {visible.map((row) => { const key = sourceKey(row); const checked = selectedKeys.includes(key); const incompatible = Boolean(selected.length && (row.group !== selected[0].group || row.source.url !== selectedUrl)); return <label className="bulk-evidence-row" key={key}>
          <input type="checkbox" checked={checked} disabled={incompatible || busy} onChange={(event) => toggle(row, event.target.checked)}/>
          <span className="bulk-evidence-row-main"><b>{row.source.record_title || row.source.title}</b><small>{row.group === 'scholarship' ? 'Scholarship / award' : 'University or academic programme'} · {row.source.title} · {row.source.freshness_status.replaceAll('_', ' ')}</small><span>{row.source.url}</span><small>{row.source.field_evidence.length} linked field claim(s) · {row.source.source_type} source · {row.source.official_organization || 'publisher not recorded'}</small></span>
          <a href={row.source.url} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()} aria-label={`Open source for ${row.source.record_title || row.source.title}`}><ExternalLink size={14}/></a>
        </label>; })}
        {!visible.length && <StatePanel title="No matching review candidates" text="Try another search or catalogue filter."/>}
      </div>
      {nextOffset !== null && <Button type="button" variant="secondary" disabled={loadingMore||busy} onClick={() => void load(nextOffset, true)}>{loadingMore ? 'Loading…' : 'Load more candidates'}</Button>}
      <div className="bulk-evidence-selection"><span><b>{selected.length}</b> selected · selections must share catalogue type and exact source URL</span>{selected.length>0 && <Button type="button" variant="secondary" disabled={busy} onClick={selectSameSource}><CheckCheck size={14}/> Select visible records using this source</Button>}</div>
      {selected.length>0 && <section className="bulk-evidence-form" aria-labelledby="bulk-review-heading">
        <div className="card-heading"><div><Eyebrow>HUMAN REVIEW REQUIRED</Eyebrow><h3 id="bulk-review-heading">Shared source packet · {selected.length} candidate(s)</h3></div><ShieldCheck size={17}/></div>
        <p className="bulk-evidence-url">Exact shared source: <a href={selectedUrl} target="_blank" rel="noreferrer">{selectedUrl}</a></p>
        <label className="field"><span>Source snapshot (HTML, XHTML, text, JSON or PDF · max 1 MiB)</span><input type="file" accept=".html,.htm,.xhtml,.txt,.pdf,.json,text/html,application/xhtml+xml,text/plain,application/pdf,application/json" onChange={(event) => { setFile(event.target.files?.[0] ?? null); setSnapshotHash(''); }}/><small>{file ? `${file.name} · ${file.size.toLocaleString()} bytes` : 'Upload the exact page snapshot after opening and checking the official publisher page.'}{snapshotHash ? ` · SHA-256 ${snapshotHash}` : ''}</small></label>
        <label className="field"><span>Shared source review rationale</span><textarea rows={2} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Publisher, access date, claims supported, and limitations"/></label>
        <label className="field"><span>Next review date (optional)</span><input type="date" value={nextReviewAt} onChange={(event) => setNextReviewAt(event.target.value)}/></label>
        <fieldset className="bulk-evidence-fields"><legend>Field claims identical across every selected candidate</legend>
          {commonFields.length ? commonFields.map((field) => <label className="bulk-evidence-field" key={field.field_name}><input type="checkbox" checked={Boolean(fieldDecisions[field.field_name])} onChange={(event) => setFieldDecisions((current) => ({ ...current, [field.field_name]: event.target.checked ? 'APPROVE_CLAIM' : '' }))}/><span><b>{field.field_name.replaceAll('_', ' ')}</b><small>{field.field_value}</small><select aria-label={`Decision for ${field.field_name}`} value={fieldDecisions[field.field_name] || ''} onChange={(event) => setFieldDecisions((current) => ({ ...current, [field.field_name]: event.target.value as ReviewDecision }))}><option value="">Leave unchanged</option><option value="APPROVE_CLAIM">Approve matching claim</option><option value="REQUEST_MORE_EVIDENCE">Request more evidence</option><option value="REJECT_CLAIM">Reject matching claim</option></select></span></label>) : <p className="catalogue-muted">Loading field comparisons, or no populated field/value pair matches across every selected candidate. No field decision can be applied in bulk.</p>}
        </fieldset>
        {Object.values(fieldDecisions).some(Boolean) && <label className="field"><span>Rationale applied to each selected field decision</span><textarea rows={2} maxLength={2000} value={fieldRationale} onChange={(event) => setFieldRationale(event.target.value)} placeholder="Explain how the exact shared snapshot supports each selected field claim"/></label>}
        <p className="bulk-evidence-warning">Each chosen claim is written separately to the append-only reviewer ledger with this snapshot SHA-256 and the authenticated reviewer. Review only claims you personally verified. Unsupported, mismatched, duplicate or conflicting records remain blocked by the existing publication gate.</p>
        <Button type="button" onClick={() => void submit()} disabled={busy||!file||notes.trim().length<5}>{busy ? 'Saving evidence…' : `Save source evidence for ${selected.length} candidates` } <CheckCheck size={14}/></Button>
      </section>}
    </>}
  </Card>;
}
