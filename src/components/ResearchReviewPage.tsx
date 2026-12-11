import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Database, Download, ExternalLink, FileCheck2, History, Loader2, LockKeyhole, Save, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { Button, Card, Eyebrow, StatePanel } from './ui';

type Source = Record<string, string> & { source_id: string };
type Candidate = {
  stableKey: string;
  recordType: 'university' | 'programme' | 'scholarship';
  canonicalId: string;
  displayName: string;
  countryCode: string;
  parentId: string;
  originalResearchIds: string[];
  reviewState: string;
  verificationStatus: string;
  importReady: boolean;
  publicStatus: string;
  historicalSourcesNotReopened: boolean;
  sourceIds: string[];
  sources: Source[];
  fieldEvidence: Array<Record<string, string>>;
  lineage: Array<Record<string, string>>;
  qualityFindings: Array<Record<string, string>>;
  unresolvedItems: Array<Record<string, string>>;
  duplicateConflicts: Array<Record<string, string>>;
  nusConflict: Record<string, string> | null;
};
type DecisionType = 'VERIFIED' | 'REJECTED' | 'REQUEST_MORE_EVIDENCE' | 'DUPLICATE_CONFIRMED' | 'DISTINCT_IDENTITIES' | 'INSUFFICIENT_EVIDENCE';
type DecisionDraft = {
  stableKey: string;
  canonicalId: string;
  originalResearchIds: string[];
  decision: DecisionType;
  sourceId: string;
  evidenceSha256: string;
  rationale: string;
  createdAt: string;
  reviewerIdentity: 'authenticated_admin_session_required';
};
type Packet = {
  title: string;
  datasetLabel: string;
  readOnly: boolean;
  database_written: boolean;
  import_performed: false;
  publication_performed: false;
  persistence: {
    enabled: boolean;
    mode?: string;
    state?: string;
    databaseWritten?: boolean;
    reason: string;
    batch?: { id: string; status: string; source_count: number; record_count: number; database_written: boolean; created_at: string; updated_at: string } | null;
    counts?: { sourceCount: number; recordCount: number; lineageCount: number; qualityFindingCount: number };
  };
  policy: Record<string, boolean>;
  counts: Record<string, number>;
  provenance: { generatedAt: string; sourceZip: string; manifestVerification: { hashesPass: boolean; fileCount: number; archiveHashPass?: boolean; archiveSha256?: string }; archiveManifestVerification?: { hashesPass: boolean; fileCount: number; verifiedCount: number; failures: string[] }; archiveMirrorMismatches?: string[]; previewFiles: string[]; handoffFiles: string[] };
  historicalSlice63: { label: string; candidateCount: number; sha256sums: { allPass: boolean; listed: number; verified: number; failures: string[] }; snapshotManifestFiles: number; verifiedSnapshotHashes: number; integrityPass: boolean };
  unresolved: Array<Record<string, string>>;
  duplicateConflicts: Array<Record<string, string>>;
  nusConflicts: Array<Record<string, string>>;
  candidates: Candidate[];
};

const csvEscape = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;
function downloadCsv(candidates: Candidate[], drafts: Record<string, DecisionDraft>) {
  const columns = ['stable_key', 'record_type', 'canonical_id', 'display_name', 'country_code', 'original_research_ids', 'review_state', 'verification_status', 'import_ready', 'public_status', 'historical_sources_not_reopened', 'source_ids', 'quality_findings', 'unresolved_items', 'duplicate_conflicts', 'nus_quarantined', 'offline_draft_decision', 'offline_draft_source_id', 'offline_draft_evidence_sha256', 'offline_draft_rationale'];
  const rows = candidates.map((candidate) => { const draft = drafts[candidate.stableKey]; return [candidate.stableKey, candidate.recordType, candidate.canonicalId, candidate.displayName, candidate.countryCode, candidate.originalResearchIds.join('|'), candidate.reviewState, candidate.verificationStatus, String(candidate.importReady), candidate.publicStatus, String(candidate.historicalSourcesNotReopened), candidate.sourceIds.join('|'), String(candidate.qualityFindings.length), String(candidate.unresolvedItems.length), String(candidate.duplicateConflicts.length), String(Boolean(candidate.nusConflict)), draft?.decision ?? '', draft?.sourceId ?? '', draft?.evidenceSha256 ?? '', draft?.rationale ?? '']; });
  const body = [columns.join(','), ...rows.map((row) => row.map(csvEscape).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([`${body}\n`], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'proofpath-v19-research-review.csv'; anchor.click(); URL.revokeObjectURL(url);
}
function downloadJson(packet: Packet, drafts: Record<string, DecisionDraft>, importPlan: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ packet, offlineDecisionDrafts: Object.values(drafts), importPlan }, null, 2)], { type: 'application/json;charset=utf-8' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'proofpath-v19-research-review-packet.json'; anchor.click(); URL.revokeObjectURL(url);
}
const label = (value: string) => value.replaceAll('_', ' ');

function CandidateDetail({ candidate, draft, onSaveDraft, onClearDraft }: { candidate: Candidate; draft?: DecisionDraft; onSaveDraft: (draft: DecisionDraft) => void; onClearDraft: () => void }) {
  const [decision, setDecision] = useState<DecisionType>(draft?.decision ?? 'REQUEST_MORE_EVIDENCE');
  const [sourceId, setSourceId] = useState(draft?.sourceId ?? candidate.sourceIds[0] ?? '');
  const [evidenceSha256, setEvidenceSha256] = useState(draft?.evidenceSha256 ?? '');
  const [rationale, setRationale] = useState(draft?.rationale ?? '');
  useEffect(() => { setDecision(draft?.decision ?? 'REQUEST_MORE_EVIDENCE'); setSourceId(draft?.sourceId ?? candidate.sourceIds[0] ?? ''); setEvidenceSha256(draft?.evidenceSha256 ?? ''); setRationale(draft?.rationale ?? ''); }, [candidate.stableKey, draft]);
  const hashValid = /^[a-f0-9]{64}$/i.test(evidenceSha256.trim());
  const saveDraft = () => { if (!sourceId || !hashValid || rationale.trim().length < 10) return; onSaveDraft({ stableKey: candidate.stableKey, canonicalId: candidate.canonicalId, originalResearchIds: candidate.originalResearchIds, decision, sourceId, evidenceSha256: evidenceSha256.trim().toLowerCase(), rationale: rationale.trim(), createdAt: new Date().toISOString(), reviewerIdentity: 'authenticated_admin_session_required' }); };
  return <div className="research-review-detail">
    <div className="research-review-detail-heading"><div><Eyebrow>{candidate.recordType} · {candidate.countryCode || 'country unknown'}</Eyebrow><h2>{candidate.displayName || candidate.canonicalId}</h2><small>{candidate.canonicalId}</small></div><span className="research-review-status">REVIEW REQUIRED</span></div>
    <div className="research-review-tags"><span>Verification: {label(candidate.verificationStatus)}</span><span>Import-ready: no</span><span>Public: unpublished</span>{candidate.historicalSourcesNotReopened && <span><History size={12}/> Historical sources not reopened</span>}{candidate.nusConflict && <span className="research-review-danger">NUS conflict quarantined</span>}</div>
    <section><Eyebrow>IDENTITY PRESERVATION</Eyebrow><p>Canonical identity: <b>{candidate.canonicalId}</b></p><p>Original research IDs: <b>{candidate.originalResearchIds.length ? candidate.originalResearchIds.join(', ') : 'none matched in the preserved Batch 1 mapping'}</b></p></section>
    <section><Eyebrow>SOURCE EVIDENCE · {candidate.sources.length}</Eyebrow>{candidate.sources.length ? candidate.sources.map((source) => <article className="research-review-source" key={source.source_id}><div><b>{source.publisher || 'Publisher not stated'}</b><small>{source.page_title || source.source_id} · {source.source_id}</small><small>{source.reconciliation_access_status || source.last_v3_access_status || 'access status not stated'}</small></div><a href={source.canonical_url} target="_blank" rel="noreferrer">Open source <ExternalLink size={12}/></a></article>) : <p className="research-review-muted">No source row was directly associated with this candidate in the retained handoff; missing evidence stays visible as unknown.</p>}</section>
    <section><Eyebrow>FIELD EVIDENCE · {candidate.fieldEvidence.length}</Eyebrow>{candidate.fieldEvidence.length ? <div className="research-review-evidence-list">{candidate.fieldEvidence.slice(0, 18).map((row, index) => <article key={`${row.source_id}-${row.field_key}-${index}`}><b>{row.field_key || 'field'}</b><span>{row.supporting_claim || row.limitations || 'Claim text not provided.'}</span><small>{row.source_id} · {row.source_status || 'status unknown'}</small></article>)}</div> : <p className="research-review-muted">No field-level evidence row is associated with this candidate.</p>}</section>
    <section><Eyebrow>QUALITY AND GOVERNANCE</Eyebrow><div className="research-review-findings">{candidate.qualityFindings.slice(0, 10).map((finding, index) => <span key={`${finding.code}-${index}`}>{finding.code}: {finding.message}</span>)}{candidate.unresolvedItems.map((item, index) => <span key={`u-${item.original_research_id}-${index}`}>Unresolved {item.original_research_id}: {item.unresolved_item}</span>)}{candidate.duplicateConflicts.map((item, index) => <span key={`d-${item.original_research_id}-${index}`}>Duplicate relationship {item.original_research_id}: {item.duplicate_resolution}</span>)}{candidate.nusConflict && <span>NUS quarantine: {candidate.nusConflict.reason || 'manifest and disk evidence conflict; no automatic resolution'}</span>}</div></section>
    <section><Eyebrow>LINEAGE · {candidate.lineage.length} rows</Eyebrow><p className="research-review-muted">Lineage is retained for audit; this interface does not create a verification, import, approval or publication decision.</p></section>
    <section className="research-review-draft"><div className="card-heading"><div><Eyebrow>OFFLINE DECISION DRAFT</Eyebrow><h3>{draft ? 'Draft captured locally' : 'Prepare a review decision'}</h3></div><ClipboardCheck size={16}/></div><p className="research-review-muted">This creates an exportable browser-local draft only. Reviewer identity will be derived from the authenticated admin session when persistence is separately authorized; a self-entered name is never accepted as identity.</p><label><span>Decision</span><select value={decision} onChange={(event) => setDecision(event.target.value as DecisionType)}><option value="VERIFIED">Verified</option><option value="REJECTED">Rejected</option><option value="REQUEST_MORE_EVIDENCE">Request more evidence</option><option value="DUPLICATE_CONFIRMED">Duplicate confirmed</option><option value="DISTINCT_IDENTITIES">Distinct identities</option><option value="INSUFFICIENT_EVIDENCE">Insufficient evidence</option></select></label><label><span>Exact source reference</span><select value={sourceId} onChange={(event) => setSourceId(event.target.value)}><option value="">Select a source</option>{candidate.sources.map((source) => <option value={source.source_id} key={source.source_id}>{source.source_id} · {source.page_title || source.publisher || 'source'}</option>)}</select></label><label><span>Source SHA-256</span><input value={evidenceSha256} onChange={(event) => setEvidenceSha256(event.target.value)} placeholder="64 hexadecimal characters" inputMode="text" autoComplete="off"/><small>{candidate.sources.length ? 'Use the exact hash from the retained source artifact manifest. The packet does not invent hashes.' : 'No source is associated with this candidate; the draft remains blocked.'}</small></label><label><span>Evidence-based rationale</span><textarea value={rationale} onChange={(event) => setRationale(event.target.value)} rows={4} maxLength={4000} placeholder="Explain the evidence checked, limitations and requested gate."/></label><div className="research-review-draft-actions"><Button type="button" disabled={!sourceId || !hashValid || rationale.trim().length < 10} onClick={saveDraft}><Save size={14}/> {draft ? 'Replace draft' : 'Save offline draft'}</Button>{draft && <Button type="button" variant="ghost" onClick={onClearDraft}><Trash2 size={14}/> Clear draft</Button>}</div><small className="research-review-draft-status">{draft ? `Captured ${new Date(draft.createdAt).toLocaleString()} · not persisted` : 'No decision captured'}</small></section>
  </div>;
}

export function ResearchReviewPage() {
  const [packet, setPacket] = useState<Packet | null>(null);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [status, setStatus] = useState('all');
  const [selectedKey, setSelectedKey] = useState('');
  const [drafts, setDrafts] = useState<Record<string, DecisionDraft>>({});
  const [importPlan, setImportPlan] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [persisting, setPersisting] = useState(false);
  const [persistMessage, setPersistMessage] = useState('');
  const [persistError, setPersistError] = useState('');
  useEffect(() => { try { const raw = sessionStorage.getItem('proofpath-v19-review-drafts'); if (raw) setDrafts(JSON.parse(raw) as Record<string, DecisionDraft>); } catch { /* private browser storage may be unavailable */ } }, []);
  useEffect(() => { try { sessionStorage.setItem('proofpath-v19-review-drafts', JSON.stringify(drafts)); } catch { /* drafts remain in memory */ } }, [drafts]);
  useEffect(() => { let active = true; void api<Packet>('/admin/research-review/packet').then((value) => { if (active) { setPacket(value); setSelectedKey(value.candidates[0]?.stableKey ?? ''); } }).catch((cause) => active && setError(cause instanceof Error ? cause.message : 'Could not load the V23 research review packet.')).finally(() => active && setLoading(false)); return () => { active = false; }; }, []);
  useEffect(() => { if (packet && !importPlan) void api('/admin/research-review/import-plan').then(setImportPlan).catch(() => setImportPlan(null)); }, [packet, importPlan]);
  const filtered = useMemo(() => (packet?.candidates ?? []).filter((candidate) => { const haystack = `${candidate.displayName} ${candidate.canonicalId} ${candidate.countryCode} ${candidate.originalResearchIds.join(' ')}`.toLowerCase(); return (!query || haystack.includes(query.toLowerCase())) && (type === 'all' || candidate.recordType === type) && (status === 'all' || (status === 'historical' ? candidate.historicalSourcesNotReopened : status === 'unresolved' ? candidate.unresolvedItems.length > 0 : status === 'conflict' ? candidate.duplicateConflicts.length > 0 || Boolean(candidate.nusConflict) : candidate.reviewState === status)); }), [packet, query, type, status]);
  const selected = filtered.find((candidate) => candidate.stableKey === selectedKey) ?? filtered[0];
  if (loading) return <main className="page-content research-review-page"><StatePanel tone="loading" title="Loading V23 research review" text="Reading the source-linked 71-candidate offline packet…" /></main>;
  if (error || !packet) return <main className="page-content research-review-page"><StatePanel tone="error" title="V23 research review unavailable" text={error || 'No research review packet was returned.'} /></main>;
  const stageCandidates = async () => {
    if (!packet?.persistence.enabled || packet.persistence.state !== 'not_staged' || !packet.provenance.manifestVerification.hashesPass) return;
    setPersisting(true); setPersistMessage(''); setPersistError('');
    try {
      const result = await api<{ idempotent: boolean }>('/admin/research-review/persist', { method: 'POST', body: JSON.stringify({}) });
      setPersistMessage(result.idempotent ? 'This exact research packet was already staged; no duplicate rows were created.' : 'The 71 candidates, source hashes, lineage and quality findings are now staged in the database review queue.');
      const updated = await api<Packet>('/admin/research-review/packet');
      setPacket(updated);
    } catch (cause) {
      setPersistError(cause instanceof Error ? cause.message : 'The research packet could not be staged. No verification or publication was performed.');
    } finally { setPersisting(false); }
  };
  const saveDraft = (draft: DecisionDraft) => setDrafts((current) => ({ ...current, [draft.stableKey]: draft }));
  const clearDraft = (stableKey: string) => setDrafts((current) => { const next = { ...current }; delete next[stableKey]; return next; });
  const downloadImportPlan = () => { if (!importPlan) return; const url = URL.createObjectURL(new Blob([JSON.stringify(importPlan, null, 2)], { type: 'application/json;charset=utf-8' })); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'proofpath-v19-import-readiness-plan.json'; anchor.click(); URL.revokeObjectURL(url); };
  return <main className="page-content research-review-page">
    <div className="page-heading research-review-heading"><div><Eyebrow>ADMINISTRATION · V23 RESEARCH REVIEW</Eyebrow><h1>Review the evidence before promotion.</h1><p>Administrator-only evidence review for the 71-candidate V19 research packet. You can stage the source-backed candidates into the private database review queue; staging does not verify, approve, import into the public catalogue or publish any record.</p></div><div className="research-review-actions">{packet.persistence.state === 'not_staged' ? <Button onClick={stageCandidates} disabled={persisting || !packet.persistence.enabled || !packet.provenance.manifestVerification.hashesPass}>{persisting ? <Loader2 size={14} className="spin"/> : <Database size={14}/>} {persisting ? 'Staging candidates…' : 'Stage 71 candidates'}</Button> : <Button variant="secondary" disabled><CheckCircle2 size={14}/> Staged in database</Button>}<Button variant="secondary" onClick={() => downloadCsv(filtered, drafts)}><Download size={14}/> Export filtered CSV</Button><Button variant="secondary" onClick={downloadImportPlan} disabled={!importPlan}><Download size={14}/> Export import plan</Button><Button variant="ghost" onClick={() => downloadJson(packet, drafts, importPlan)}><Download size={14}/> Export packet JSON</Button></div></div>
    <div className="research-review-safety" role="status"><ShieldAlert size={17}/><div><b>Review-only governance boundary.</b><span>database_written={String(packet.database_written)} · import_performed=false · publication_performed=false · all 71 candidates remain review-required until named human verification.</span></div><LockKeyhole size={15}/></div>
    <Card className="research-review-persistence"><div className="research-review-persistence-copy"><Eyebrow>DATABASE REVIEW QUEUE</Eyebrow><h2>{packet.persistence.state === 'not_staged' ? 'Candidates are ready for safe staging' : 'Candidate packet staged successfully'}</h2><p>{packet.persistence.reason}</p><small>{packet.persistence.batch ? `Batch ${packet.persistence.batch.id} · ${packet.persistence.batch.status} · created ${new Date(packet.persistence.batch.created_at).toLocaleString()}` : 'No database batch exists yet. The staging action is idempotent and preserves the candidate review state.'}</small>{persistMessage && <p className="research-review-persist-success" role="status">{persistMessage}</p>}{persistError && <p className="research-review-persist-error" role="alert">{persistError}</p>}</div><div className="research-review-persistence-stats"><span><b>{packet.persistence.counts?.recordCount ?? packet.counts.reviewRequired}</b><small>Candidates</small></span><span><b>{packet.persistence.counts?.sourceCount ?? packet.counts.sourceRows}</b><small>Source artifacts</small></span><span><b>{packet.persistence.counts?.lineageCount ?? packet.counts.lineageRows}</b><small>Lineage rows</small></span><span><b>{packet.persistence.counts?.qualityFindingCount ?? packet.counts.qualityFindings}</b><small>Quality findings</small></span></div></Card>
    <section className="research-review-metrics" aria-label="V19 research counts">{[['Universities', packet.counts.universities], ['Programmes', packet.counts.programmes], ['Scholarships / awards', packet.counts.scholarships], ['Review required', packet.counts.reviewRequired], ['Quality findings', packet.counts.qualityFindings], ['Lineage rows', packet.counts.lineageRows]].map(([name, value]) => <Card key={String(name)}><Eyebrow>{String(name)}</Eyebrow><strong>{Number(value)}</strong><small>Source-backed inventory</small></Card>)}</section>
    <Card className="research-review-provenance"><div className="card-heading"><div><Eyebrow>PROVENANCE AND INTEGRITY</Eyebrow><h2>{packet.datasetLabel}</h2></div><FileCheck2 size={17}/></div><div className="research-review-provenance-grid"><span>Preview manifest: {packet.provenance.manifestVerification.hashesPass ? 'PASS' : 'FAIL'} · {packet.provenance.manifestVerification.fileCount} files</span><span>Original handoff ZIP SHA-256: {packet.provenance.manifestVerification.archiveHashPass ? 'PASS' : 'FAIL'}</span><span>Embedded ZIP manifest: {packet.provenance.archiveManifestVerification?.hashesPass ? 'PASS' : 'FAIL'} · {packet.provenance.archiveManifestVerification?.verifiedCount ?? 0}/{packet.provenance.archiveManifestVerification?.fileCount ?? 0} files</span>{packet.provenance.archiveMirrorMismatches?.length ? <span>Non-authoritative CSV mirror differs: {packet.provenance.archiveMirrorMismatches.join(', ')} · archived copy is used</span> : null}<span>Slice 6.3 SHA-256SUMS: {packet.historicalSlice63.sha256sums.allPass ? 'PASS' : 'FAIL'} · {packet.historicalSlice63.sha256sums.verified}/{packet.historicalSlice63.sha256sums.listed}</span><span>Slice 6.3 snapshot manifest: {packet.historicalSlice63.integrityPass ? 'PASS' : 'FAIL'} · {packet.historicalSlice63.verifiedSnapshotHashes}/{packet.historicalSlice63.snapshotManifestFiles}</span><span>Historical sources not reopened: {packet.counts.historicalSourcesNotReopened}</span><span>Unresolved research items: {packet.counts.unresolvedItems}</span><span>NUS conflicts quarantined: {packet.counts.nusConflicts}</span></div></Card>
    <div className="research-review-layout"><Card className="research-review-queue"><div className="card-heading"><div><Eyebrow>CANDIDATE QUEUE · {filtered.length} OF {packet.candidates.length}</Eyebrow><h2>Every record remains review-required</h2></div><Search size={16}/></div><div className="research-review-controls"><label><span>Search</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, canonical ID or research ID"/></label><label><span>Type</span><select value={type} onChange={(event) => setType(event.target.value)}><option value="all">All types</option><option value="university">Universities</option><option value="programme">Programmes</option><option value="scholarship">Scholarships / awards</option></select></label><label><span>Review signal</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All records</option><option value="review_required">Review required</option><option value="historical">Historical not reopened</option><option value="unresolved">Unresolved evidence</option><option value="conflict">Duplicate / NUS conflict</option></select></label></div><div className="research-review-table-wrap"><table><thead><tr><th>Candidate</th><th>Type</th><th>Country</th><th>Evidence</th><th>Status</th></tr></thead><tbody>{filtered.map((candidate) => <tr key={candidate.stableKey} className={candidate.stableKey === selected?.stableKey ? 'selected' : ''} onClick={() => setSelectedKey(candidate.stableKey)} tabIndex={0} onKeyDown={(event) => event.key === 'Enter' && setSelectedKey(candidate.stableKey)}><td><b>{candidate.displayName || candidate.canonicalId}</b><small>{candidate.canonicalId}</small></td><td>{candidate.recordType}</td><td>{candidate.countryCode || '—'}</td><td>{candidate.sources.length} sources · {candidate.fieldEvidence.length} fields</td><td><span className="research-review-status">review required</span>{drafts[candidate.stableKey] && <small className="research-review-draft-indicator">draft captured</small>}{candidate.nusConflict && <small className="research-review-danger">NUS quarantined</small>}</td></tr>)}</tbody></table>{!filtered.length && <p className="research-review-muted">No candidates match the current filter.</p>}</div></Card><Card className="research-review-detail-card">{selected ? <CandidateDetail candidate={selected} draft={drafts[selected.stableKey]} onSaveDraft={saveDraft} onClearDraft={() => clearDraft(selected.stableKey)}/> : <StatePanel title="Select a candidate" text="Choose a review row to inspect evidence and lineage."/>}</Card></div>
  </main>;
}
