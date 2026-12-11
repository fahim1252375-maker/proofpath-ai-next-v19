import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Database, Download, ExternalLink, FileCheck2, History, Loader2, LockKeyhole, Save, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../auth';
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
  unlinkedSourceIds: string[];
  unlinkedSources: Source[];
  fieldEvidence: Array<Record<string, string>>;
  lineage: Array<Record<string, string>>;
  qualityFindings: Array<Record<string, string>>;
  unresolvedItems: Array<Record<string, string>>;
  duplicateConflicts: Array<Record<string, string>>;
  nusConflict: Record<string, string> | null;
  reviewReference: { referenceType: 'claim'; referenceId: string; entityId: string; sourceId: string; evidenceSha256: string; approvalBlocked: boolean; approvalBlockReason: string; duplicateReferenceIds: string[] } | null;
};
type DecisionType = 'VERIFIED' | 'REJECTED' | 'REQUEST_MORE_EVIDENCE' | 'DUPLICATE_CONFIRMED' | 'DISTINCT_IDENTITIES' | 'INSUFFICIENT_EVIDENCE';
type LedgerDecisionType = 'APPROVE_CLAIM' | 'REJECT_CLAIM' | 'REQUEST_MORE_EVIDENCE' | 'CONFIRM_DUPLICATE' | 'REJECT_DUPLICATE';
type LedgerDecision = { decision_id: string; reference_type: 'claim' | 'duplicate'; reference_id: string; reviewer_id: string; decision_type: LedgerDecisionType; rationale: string; evidence_sha256: string; created_at: string; supersedes_decision_id: string | null };
type DecisionSubmission = { referenceType: 'claim' | 'duplicate'; referenceId: string; entityId: string; sourceId: string; decisionType: LedgerDecisionType; rationale: string; evidenceSha256: string; supersedesDecisionId?: string };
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
  decisionLedger: { enabled: boolean; reason: string };
  policy: Record<string, boolean>;
  counts: Record<string, number>;
  reconciliation: {
    unresolvedResearch: { sourceRows: number; candidateRows: number; candidateCountsByType: Record<string, number> };
    duplicateMappings: { previewDeclaredCount: number; sourceCsvRows: number; unresolvedSourceRows: number; candidateConflictRows: number; unresolvedOriginalResearchIds: string[] };
    sourceReopen: { sourceRows: number; notReopenedRows: number; otherReferenceIds: string[] };
  };
  provenance: { generatedAt: string; sourceZip: string; manifestVerification: { hashesPass: boolean; fileCount: number; archiveHashPass?: boolean; archiveSha256?: string }; archiveManifestVerification?: { hashesPass: boolean; fileCount: number; verifiedCount: number; failures: string[] }; archiveMirrorMismatches?: string[]; previewFiles: string[]; handoffFiles: string[] };
  historicalSlice63: { label: string; candidateCount: number; sha256sums: { allPass: boolean; listed: number; verified: number; failures: string[] }; snapshotManifestFiles: number; verifiedSnapshotHashes: number; integrityPass: boolean };
  unresolved: Array<Record<string, string>>;
  duplicateConflicts: Array<Record<string, string>>;
  nusConflicts: Array<Record<string, string>>;
  candidates: Candidate[];
};
type ImportPlan = { records: Array<{ stableKey: string; blockers: string[]; importReady: boolean; approved: boolean; published: boolean }>; database_written: false; import_performed: false; publication_performed: false };

const csvEscape = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;
function downloadCsv(candidates: Candidate[], drafts: Record<string, DecisionDraft>) {
  const columns = ['stable_key', 'record_type', 'canonical_id', 'display_name', 'country_code', 'original_research_ids', 'review_state', 'verification_status', 'import_ready', 'public_status', 'historical_sources_not_reopened', 'source_ids', 'unlinked_source_ids', 'quality_findings', 'unresolved_items', 'duplicate_conflicts', 'nus_quarantined', 'offline_draft_decision', 'offline_draft_source_id', 'offline_draft_evidence_sha256', 'offline_draft_rationale'];
  const rows = candidates.map((candidate) => { const draft = drafts[candidate.stableKey]; return [candidate.stableKey, candidate.recordType, candidate.canonicalId, candidate.displayName, candidate.countryCode, candidate.originalResearchIds.join('|'), candidate.reviewState, candidate.verificationStatus, String(candidate.importReady), candidate.publicStatus, String(candidate.historicalSourcesNotReopened), candidate.sourceIds.join('|'), candidate.unlinkedSourceIds.join('|'), String(candidate.qualityFindings.length), String(candidate.unresolvedItems.length), String(candidate.duplicateConflicts.length), String(Boolean(candidate.nusConflict)), draft?.decision ?? '', draft?.sourceId ?? '', draft?.evidenceSha256 ?? '', draft?.rationale ?? '']; });
  const body = [columns.join(','), ...rows.map((row) => row.map(csvEscape).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([`${body}\n`], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'proofpath-v19-research-review.csv'; anchor.click(); URL.revokeObjectURL(url);
}
function downloadJson(packet: Packet, drafts: Record<string, DecisionDraft>, importPlan: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ packet, offlineDecisionDrafts: Object.values(drafts), importPlan }, null, 2)], { type: 'application/json;charset=utf-8' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'proofpath-v19-research-review-packet.json'; anchor.click(); URL.revokeObjectURL(url);
}
const label = (value: string) => value.replaceAll('_', ' ');

function CandidateDetail({ candidate, draft, decisions, ledgerEnabled, ledgerReason, onSaveDraft, onClearDraft, onPersistDecision }: { candidate: Candidate; draft?: DecisionDraft; decisions: LedgerDecision[]; ledgerEnabled: boolean; ledgerReason: string; onSaveDraft: (draft: DecisionDraft) => void; onClearDraft: () => void; onPersistDecision: (submission: DecisionSubmission) => Promise<void> }) {
  const [referenceType, setReferenceType] = useState<'claim' | 'duplicate'>('claim');
  const [duplicateIndex, setDuplicateIndex] = useState(0);
  const [decision, setDecision] = useState<LedgerDecisionType>('REQUEST_MORE_EVIDENCE');
  const [rationale, setRationale] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  useEffect(() => { setReferenceType('claim'); setDuplicateIndex(0); setDecision('REQUEST_MORE_EVIDENCE'); setRationale(''); setMessage(''); setFailure(''); }, [candidate.stableKey]);
  const reviewReference = candidate.reviewReference;
  const duplicateReferenceId = reviewReference?.duplicateReferenceIds[duplicateIndex] ?? '';
  const referenceId = referenceType === 'claim' ? reviewReference?.referenceId ?? '' : duplicateReferenceId;
  const relevantHistory = decisions.filter((item) => item.reference_type === referenceType && item.reference_id === referenceId);
  const latestDecision = relevantHistory.at(-1);
  const approvalBlocked = referenceType === 'claim' && decision === 'APPROVE_CLAIM' && Boolean(reviewReference?.approvalBlocked);
  const duplicateBlocked = referenceType === 'duplicate' && Boolean(candidate.nusConflict) && decision !== 'REQUEST_MORE_EVIDENCE';
  const saveDraft = () => {
    if (!reviewReference || rationale.trim().length < 5) return;
    const draftDecision: DecisionType = decision === 'APPROVE_CLAIM' ? 'VERIFIED' : decision === 'REJECT_CLAIM' ? 'REJECTED' : decision === 'CONFIRM_DUPLICATE' ? 'DUPLICATE_CONFIRMED' : decision === 'REJECT_DUPLICATE' ? 'DISTINCT_IDENTITIES' : 'REQUEST_MORE_EVIDENCE';
    onSaveDraft({ stableKey: candidate.stableKey, canonicalId: candidate.canonicalId, originalResearchIds: candidate.originalResearchIds, decision: draftDecision, sourceId: reviewReference.sourceId, evidenceSha256: reviewReference.evidenceSha256, rationale: rationale.trim(), createdAt: new Date().toISOString(), reviewerIdentity: 'authenticated_admin_session_required' });
  };
  const submitDecision = async () => {
    if (!reviewReference || !referenceId || rationale.trim().length < 5 || !ledgerEnabled || approvalBlocked || duplicateBlocked) return;
    setSaving(true); setMessage(''); setFailure('');
    try {
      await onPersistDecision({ referenceType, referenceId, entityId: reviewReference.entityId, sourceId: reviewReference.sourceId, decisionType: decision, rationale: rationale.trim(), evidenceSha256: reviewReference.evidenceSha256, ...(latestDecision ? { supersedesDecisionId: latestDecision.decision_id } : {}) });
      setMessage('Decision appended to the reviewer ledger. No catalogue import or publication occurred.');
      setRationale('');
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : 'The decision was not recorded.');
    } finally { setSaving(false); }
  };
  return <div className="research-review-detail">
    <div className="research-review-detail-heading"><div><Eyebrow>{candidate.recordType} · {candidate.countryCode || 'country unknown'}</Eyebrow><h2>{candidate.displayName || candidate.canonicalId}</h2><small>{candidate.canonicalId}</small></div><span className="research-review-status">REVIEW REQUIRED</span></div>
    <div className="research-review-tags"><span>Verification: {label(candidate.verificationStatus)}</span><span>Import-ready: no</span><span>Public: unpublished</span>{candidate.historicalSourcesNotReopened && <span><History size={12}/> Historical sources not reopened</span>}{candidate.nusConflict && <span className="research-review-danger">NUS conflict quarantined</span>}</div>
    <section><Eyebrow>IDENTITY PRESERVATION</Eyebrow><p>Canonical identity: <b>{candidate.canonicalId}</b></p><p>Original research IDs: <b>{candidate.originalResearchIds.length ? candidate.originalResearchIds.join(', ') : 'none matched in the preserved Batch 1 mapping'}</b></p></section>
    <section><Eyebrow>SOURCE EVIDENCE · {candidate.sources.length}</Eyebrow>{candidate.sources.length ? candidate.sources.map((source) => <article className="research-review-source" key={source.source_id}><div><b>{source.publisher || 'Publisher not stated'}</b><small>{source.page_title || source.source_id} · {source.source_id}</small><small>{source.reconciliation_access_status || source.last_v3_access_status || 'access status not stated'}</small></div><a href={source.canonical_url} target="_blank" rel="noreferrer">Open source <ExternalLink size={12}/></a></article>) : <p className="research-review-muted">No source row was directly associated with this candidate in the retained handoff; missing evidence stays visible as unknown.</p>}</section>
    {candidate.unlinkedSourceIds.length > 0 && <details className="research-review-unlinked-sources"><summary>Unlinked source references · {candidate.unlinkedSourceIds.length}</summary><p>These packet references are not mapped to a field for this candidate and are not counted as supporting evidence.</p><ul>{candidate.unlinkedSourceIds.map((id) => { const source = candidate.unlinkedSources.find((item) => item.source_id === id); return <li key={id}><b>{id}</b>{source?.publisher ? ` · ${source.publisher}` : ''}{source?.canonical_url ? <> · <a href={source.canonical_url} target="_blank" rel="noreferrer">Open source <ExternalLink size={12}/></a></> : ''}</li>; })}</ul></details>}
    <section><Eyebrow>FIELD EVIDENCE · {candidate.fieldEvidence.length}</Eyebrow>{candidate.fieldEvidence.length ? <div className="research-review-evidence-list" role="region" aria-label="Field evidence" tabIndex={0}>{candidate.fieldEvidence.slice(0, 18).map((row, index) => <article key={`${row.source_id}-${row.field_key}-${index}`}><b>{row.field_key || 'field'}</b><span>{row.supporting_claim || row.limitations || 'Claim text not provided.'}</span><small>{row.source_id} · {row.source_status || 'status unknown'}</small></article>)}</div> : <p className="research-review-muted">No field-level evidence row is associated with this candidate.</p>}</section>
    <section><Eyebrow>QUALITY AND GOVERNANCE</Eyebrow><div className="research-review-findings">{candidate.qualityFindings.map((finding, index) => <span key={`${finding.code}-${index}`}>{finding.code}: {finding.message}</span>)}{candidate.unresolvedItems.map((item, index) => <span key={`u-${item.original_research_id}-${index}`}>Unresolved {item.original_research_id}: {item.unresolved_item}</span>)}{candidate.duplicateConflicts.map((item, index) => <span key={`d-${item.original_research_id}-${index}`}>Duplicate relationship {item.original_research_id}: {item.duplicate_resolution}</span>)}{candidate.nusConflict && <span>NUS quarantine: {candidate.nusConflict.reason || 'manifest and disk evidence conflict; no automatic resolution'}</span>}</div></section>
    <section><Eyebrow>LINEAGE · {candidate.lineage.length} rows</Eyebrow><div className="research-review-lineage" role="region" aria-label="Candidate lineage" tabIndex={0}>{candidate.lineage.map((row, index) => <article key={`${row.sourcePath}-${row.field}-${index}`}><b>{row.field || 'field'}</b><span>{row.normalizedValue || 'not stated'}</span><small>{row.sourcePath} · source row: {row.rawValue || 'empty'} · {row.reviewState || 'review required'}</small></article>)}</div></section>
    <section className="research-review-draft"><div className="card-heading"><div><Eyebrow>HUMAN REVIEW DECISION</Eyebrow><h3>{ledgerEnabled ? 'Append an auditable decision' : 'Prepare a local draft'}</h3></div><ClipboardCheck size={16}/></div><p className="research-review-muted">{ledgerReason} Decisions record reviewer intent only. They do not verify the record, import data or publish a catalogue entry.</p>
      <label><span>Decision reference</span><select value={referenceType} onChange={(event) => { const next = event.target.value as 'claim' | 'duplicate'; setReferenceType(next); setDecision(next === 'claim' || candidate.nusConflict ? 'REQUEST_MORE_EVIDENCE' : 'CONFIRM_DUPLICATE'); setMessage(''); setFailure(''); }}><option value="claim">Candidate claim</option><option value="duplicate" disabled={!candidate.duplicateConflicts.length}>Duplicate relationship ({candidate.duplicateConflicts.length})</option></select></label>
      {referenceType === 'duplicate' && <label><span>Duplicate issue</span><select value={String(duplicateIndex)} onChange={(event) => setDuplicateIndex(Number(event.target.value))}>{candidate.duplicateConflicts.map((issue, index) => <option value={index} key={`${issue.original_research_id}-${index}`}>{issue.original_research_id || `Issue ${index + 1}`} · {issue.duplicate_resolution || 'unresolved'}</option>)}</select></label>}
      <label><span>Decision</span><select value={decision} onChange={(event) => setDecision(event.target.value as LedgerDecisionType)}>{referenceType === 'claim' ? <><option value="REQUEST_MORE_EVIDENCE">Hold · request more evidence</option><option value="REJECT_CLAIM">Reject claim</option><option value="APPROVE_CLAIM" disabled={Boolean(reviewReference?.approvalBlocked)}>Approve claim · blocked until current field evidence is reviewed</option></> : candidate.nusConflict ? <option value="REQUEST_MORE_EVIDENCE">Hold · preserve NUS quarantine</option> : <><option value="REQUEST_MORE_EVIDENCE">Hold · request more evidence</option><option value="CONFIRM_DUPLICATE">Confirm duplicate</option><option value="REJECT_DUPLICATE">Reject duplicate relationship</option></>}</select></label>
      {reviewReference ? <div className="research-review-trusted-reference"><b>Exact packet source reference</b><code>{reviewReference.sourceId}</code><b>SHA-256</b><code>{reviewReference.evidenceSha256}</code><small>The ZIP member hash confirms preserved file integrity. It does not independently verify the claim or reopen its official source.</small></div> : <p className="research-review-danger">No manifest-backed source reference is available. Decision persistence is blocked.</p>}
      {approvalBlocked && <p className="research-review-danger" role="note">{reviewReference?.approvalBlockReason}</p>}{candidate.nusConflict && referenceType === 'duplicate' && <p className="research-review-danger" role="note">NUS remains quarantined. Only a hold/request for more evidence can be recorded; relationship resolution stays blocked.</p>}
      <label><span>Reviewer rationale (required)</span><textarea value={rationale} onChange={(event) => setRationale(event.target.value)} rows={4} minLength={5} maxLength={4000} placeholder="Record what you reviewed, limitations and why this decision is appropriate."/></label>
      <div className="research-review-draft-actions"><Button type="button" disabled={!ledgerEnabled || !reviewReference || !referenceId || rationale.trim().length < 5 || saving || approvalBlocked || duplicateBlocked} onClick={() => void submitDecision()}>{saving ? <Loader2 size={14} className="spin"/> : <Save size={14}/>} {saving ? 'Saving…' : 'Append decision'}</Button><Button type="button" variant="secondary" disabled={!reviewReference || rationale.trim().length < 5} onClick={saveDraft}><ClipboardCheck size={14}/> {draft ? 'Replace local draft' : 'Save local draft'}</Button>{draft && <Button type="button" variant="ghost" onClick={onClearDraft}><Trash2 size={14}/> Clear draft</Button>}</div>
      {!ledgerEnabled && <small className="research-review-draft-status">Ledger persistence is disabled in this environment. Local drafts remain browser-private until exported.</small>}{draft && <small className="research-review-draft-status">Local draft captured {new Date(draft.createdAt).toLocaleString()} · not persisted</small>}{message && <p className="research-review-persist-success" role="status">{message}</p>}{failure && <p className="research-review-persist-error" role="alert">{failure}</p>}
    </section>
    <section><Eyebrow>APPEND-ONLY DECISION HISTORY · {decisions.length}</Eyebrow>{decisions.length ? <div className="research-review-decision-history" role="region" aria-label="Append-only decision history" tabIndex={0}>{decisions.map((item) => <article key={item.decision_id}><b>{label(item.decision_type)}</b><span>{item.reviewer_id} · {new Date(item.created_at).toLocaleString()} · {item.reference_type}</span><p>{item.rationale}</p><small>{item.reference_id} · SHA-256 {item.evidence_sha256}{item.supersedes_decision_id ? ` · supersedes ${item.supersedes_decision_id}` : ''}</small></article>)}</div> : <p className="research-review-muted">No persisted decisions are recorded for this candidate.</p>}</section>
  </div>;
}

export function ResearchReviewPage() {
  const { user } = useAuth();
  const [packet, setPacket] = useState<Packet | null>(null);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [status, setStatus] = useState('all');
  const [selectedKey, setSelectedKey] = useState('');
  const [drafts, setDrafts] = useState<Record<string, DecisionDraft>>({});
  const [importPlan, setImportPlan] = useState<ImportPlan | null>(null);
  const [decisionHistory, setDecisionHistory] = useState<LedgerDecision[]>([]);
  const [decisionRefresh, setDecisionRefresh] = useState(0);
  const [previewCandidateKey, setPreviewCandidateKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [persisting, setPersisting] = useState(false);
  const [persistMessage, setPersistMessage] = useState('');
  const [persistError, setPersistError] = useState('');
  useEffect(() => { if (user?.role !== 'admin') return; try { const raw = sessionStorage.getItem('proofpath-v19-review-drafts'); if (raw) setDrafts(JSON.parse(raw) as Record<string, DecisionDraft>); } catch { /* private browser storage may be unavailable */ } }, [user?.role]);
  useEffect(() => { if (user?.role !== 'admin') return; try { sessionStorage.setItem('proofpath-v19-review-drafts', JSON.stringify(drafts)); } catch { /* drafts remain in memory */ } }, [drafts, user?.role]);
  useEffect(() => { if (user?.role !== 'admin') { setLoading(false); return; } let active = true; void api<Packet>('/admin/research-review/packet').then((value) => { if (active) { setPacket(value); setSelectedKey(value.candidates[0]?.stableKey ?? ''); } }).catch((cause) => active && setError(cause instanceof Error ? cause.message : 'Could not load the V23 research review packet.')).finally(() => active && setLoading(false)); return () => { active = false; }; }, [user?.role]);
  useEffect(() => { if (user?.role === 'admin' && packet && !importPlan) void api<ImportPlan>('/admin/research-review/import-plan').then(setImportPlan).catch(() => setImportPlan(null)); }, [user?.role, packet, importPlan]);
  useEffect(() => {
    if (user?.role !== 'admin' || !selectedKey) { setDecisionHistory([]); return; }
    let active = true;
    void api<{ decisions: LedgerDecision[] }>(`/admin/research-review/decisions/${encodeURIComponent(selectedKey)}`)
      .then((value) => { if (active) setDecisionHistory(value.decisions); })
      .catch(() => { if (active) setDecisionHistory([]); });
    return () => { active = false; };
  }, [user?.role, selectedKey, decisionRefresh]);
  const filtered = useMemo(() => (packet?.candidates ?? []).filter((candidate) => { const haystack = `${candidate.displayName} ${candidate.canonicalId} ${candidate.countryCode} ${candidate.originalResearchIds.join(' ')}`.toLowerCase(); return (!query || haystack.includes(query.toLowerCase())) && (type === 'all' || candidate.recordType === type) && (status === 'all' || (status === 'historical' ? candidate.historicalSourcesNotReopened : status === 'unresolved' ? candidate.unresolvedItems.length > 0 : status === 'conflict' ? candidate.duplicateConflicts.length > 0 || Boolean(candidate.nusConflict) : candidate.reviewState === status)); }), [packet, query, type, status]);
  const selected = filtered.find((candidate) => candidate.stableKey === selectedKey) ?? filtered[0];
  useEffect(() => {
    if (selectedKey !== (selected?.stableKey ?? '')) setSelectedKey(selected?.stableKey ?? '');
  }, [selectedKey, selected?.stableKey]);
  if (user?.role !== 'admin') return <main className="page-content research-review-page"><StatePanel tone="error" title="Administrator access required" text="The private research packet and reviewer workspace are restricted to administrator accounts." /></main>;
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
  const persistDecision = async (submission: DecisionSubmission) => {
    await api('/admin/research-review/decisions', { method: 'POST', body: JSON.stringify(submission) });
    setDecisionRefresh((value) => value + 1);
  };
  const downloadImportPlan = () => { if (!importPlan) return; const url = URL.createObjectURL(new Blob([JSON.stringify(importPlan, null, 2)], { type: 'application/json;charset=utf-8' })); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'proofpath-v19-import-readiness-plan.json'; anchor.click(); URL.revokeObjectURL(url); };
  return <main className="page-content research-review-page">
    <div className="page-heading research-review-heading"><div><Eyebrow>ADMINISTRATION · V23 RESEARCH REVIEW</Eyebrow><h1>Review the evidence before promotion.</h1><p>Administrator-only evidence review for the 71-candidate V19 research packet. You can stage the source-backed candidates into the private database review queue; staging does not verify, approve, import into the public catalogue or publish any record.</p></div><div className="research-review-actions">{packet.persistence.state === 'not_staged' ? <Button onClick={stageCandidates} disabled={persisting || !packet.persistence.enabled || !packet.provenance.manifestVerification.hashesPass}>{persisting ? <Loader2 size={14} className="spin"/> : <Database size={14}/>} {persisting ? 'Staging candidates…' : 'Stage 71 candidates'}</Button> : <Button variant="secondary" disabled><CheckCircle2 size={14}/> Staged in database</Button>}<Button variant="secondary" onClick={() => downloadCsv(filtered, drafts)}><Download size={14}/> Export filtered CSV</Button><Button variant="secondary" onClick={downloadImportPlan} disabled={!importPlan}><Download size={14}/> Export import plan</Button><Button variant="ghost" onClick={() => downloadJson(packet, drafts, importPlan)}><Download size={14}/> Export packet JSON</Button></div></div>
    <div className="research-review-safety" role="status"><ShieldAlert size={17}/><div><b>Review-only governance boundary.</b><span>database_written={String(packet.database_written)} · import_performed=false · publication_performed=false · all 71 candidates remain review-required until named human verification.</span></div><LockKeyhole size={15}/></div>
    <Card className="research-review-persistence"><div className="research-review-persistence-copy"><Eyebrow>DATABASE REVIEW QUEUE</Eyebrow><h2>{packet.persistence.state === 'not_staged' ? 'Candidates are ready for safe staging' : 'Candidate packet staged successfully'}</h2><p>{packet.persistence.reason}</p><small>{packet.persistence.batch ? `Batch ${packet.persistence.batch.id} · ${packet.persistence.batch.status} · created ${new Date(packet.persistence.batch.created_at).toLocaleString()}` : 'No database batch exists yet. The staging action is idempotent and preserves the candidate review state.'}</small>{persistMessage && <p className="research-review-persist-success" role="status">{persistMessage}</p>}{persistError && <p className="research-review-persist-error" role="alert">{persistError}</p>}</div><div className="research-review-persistence-stats"><span><b>{packet.persistence.counts?.recordCount ?? packet.counts.reviewRequired}</b><small>Candidates</small></span><span><b>{packet.persistence.counts?.sourceCount ?? packet.counts.sourceRows}</b><small>Source artifacts</small></span><span><b>{packet.persistence.counts?.lineageCount ?? packet.counts.lineageRows}</b><small>Lineage rows</small></span><span><b>{packet.persistence.counts?.qualityFindingCount ?? packet.counts.qualityFindings}</b><small>Quality findings</small></span></div></Card>
    <section className="research-review-metrics" aria-label="V19 research counts">{[['Universities', packet.counts.universities], ['Programmes', packet.counts.programmes], ['Scholarships / awards', packet.counts.scholarships], ['Review required', packet.counts.reviewRequired], ['Quality findings', packet.counts.qualityFindings], ['Lineage rows', packet.counts.lineageRows]].map(([name, value]) => <Card key={String(name)}><Eyebrow>{String(name)}</Eyebrow><strong>{Number(value)}</strong><small>Source-backed inventory</small></Card>)}</section>
    <Card className="research-review-reconciliation"><div className="card-heading"><div><Eyebrow>CONSOLIDATED OWNER REVIEW</Eyebrow><h2>Open evidence and reconciliation work</h2></div><ShieldAlert size={17}/></div><ul><li>{packet.reconciliation.unresolvedResearch.sourceRows} open research rows affect {packet.reconciliation.unresolvedResearch.candidateRows} candidates: {packet.reconciliation.unresolvedResearch.candidateCountsByType.university} universities, {packet.reconciliation.unresolvedResearch.candidateCountsByType.programme} programmes and {packet.reconciliation.unresolvedResearch.candidateCountsByType.scholarship} scholarship.</li><li>Duplicate totals have different scopes: the preview declares {packet.reconciliation.duplicateMappings.previewDeclaredCount}; the archived duplicate CSV contains {packet.reconciliation.duplicateMappings.sourceCsvRows} rows, including {packet.reconciliation.duplicateMappings.unresolvedSourceRows} unresolved historical mappings for {packet.reconciliation.duplicateMappings.unresolvedOriginalResearchIds.length} identities; {packet.reconciliation.duplicateMappings.candidateConflictRows} candidate-linked conflicts require separate decisions. No count is silently substituted for another.</li><li>{packet.reconciliation.sourceReopen.notReopenedRows} of {packet.reconciliation.sourceReopen.sourceRows} source references are marked historical or not reopened. Other references: {packet.reconciliation.sourceReopen.otherReferenceIds.join(', ') || 'none'}.</li><li>{packet.counts.nusConflicts} NUS source conflicts remain quarantined. All candidates remain review-required; this summary records no reviewer decision.</li></ul></Card>
    <Card className="research-review-provenance"><div className="card-heading"><div><Eyebrow>PROVENANCE AND INTEGRITY</Eyebrow><h2>{packet.datasetLabel}</h2></div><FileCheck2 size={17}/></div><div className="research-review-provenance-grid"><span>Preview manifest: {packet.provenance.manifestVerification.hashesPass ? 'PASS' : 'FAIL'} · {packet.provenance.manifestVerification.fileCount} files</span><span>Original handoff ZIP SHA-256: {packet.provenance.manifestVerification.archiveHashPass ? 'PASS' : 'FAIL'}</span><span>Embedded ZIP manifest: {packet.provenance.archiveManifestVerification?.hashesPass ? 'PASS' : 'FAIL'} · {packet.provenance.archiveManifestVerification?.verifiedCount ?? 0}/{packet.provenance.archiveManifestVerification?.fileCount ?? 0} files</span>{packet.provenance.archiveMirrorMismatches?.length ? <span>Non-authoritative CSV mirror differs: {packet.provenance.archiveMirrorMismatches.join(', ')} · archived copy is used</span> : null}<span>Slice 6.3 SHA-256SUMS: {packet.historicalSlice63.sha256sums.allPass ? 'PASS' : 'FAIL'} · {packet.historicalSlice63.sha256sums.verified}/{packet.historicalSlice63.sha256sums.listed}</span><span>Slice 6.3 snapshot manifest: {packet.historicalSlice63.integrityPass ? 'PASS' : 'FAIL'} · {packet.historicalSlice63.verifiedSnapshotHashes}/{packet.historicalSlice63.snapshotManifestFiles}</span><span>Historical sources not reopened: {packet.counts.historicalSourcesNotReopened}</span><span>Unresolved research items: {packet.counts.unresolvedItems}</span><span>NUS conflicts quarantined: {packet.counts.nusConflicts}</span></div></Card>
    <div className="research-review-layout"><Card className="research-review-queue"><div className="card-heading"><div><Eyebrow>CANDIDATE QUEUE · {filtered.length} OF {packet.candidates.length}</Eyebrow><h2>Every record remains review-required</h2></div><Search size={16}/></div><div className="research-review-controls"><label><span>Search</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, canonical ID or research ID"/></label><label><span>Type</span><select value={type} onChange={(event) => setType(event.target.value)}><option value="all">All types</option><option value="university">Universities</option><option value="programme">Programmes</option><option value="scholarship">Scholarships / awards</option></select></label><label><span>Review signal</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All records</option><option value="review_required">Review required</option><option value="historical">Historical not reopened</option><option value="unresolved">Unresolved evidence</option><option value="conflict">Duplicate / NUS conflict</option></select></label></div><div className="research-review-table-wrap" role="region" aria-label="Research candidate queue" tabIndex={0}><table><thead><tr><th>Candidate</th><th>Type</th><th>Country</th><th>Evidence</th><th>Status</th></tr></thead><tbody>{filtered.map((candidate) => <tr key={candidate.stableKey} className={candidate.stableKey === selected?.stableKey ? 'selected' : ''}><td><button type="button" className="research-review-candidate-select" aria-pressed={candidate.stableKey === selected?.stableKey} onClick={() => setSelectedKey(candidate.stableKey)}><b>{candidate.displayName || candidate.canonicalId}</b><small>{candidate.canonicalId}</small></button></td><td>{candidate.recordType}</td><td>{candidate.countryCode || '—'}</td><td>{candidate.sources.length} sources · {candidate.fieldEvidence.length} fields</td><td><span className="research-review-status">review required</span>{decisionHistory.some((item) => item.reference_id === candidate.stableKey) && <small className="research-review-draft-indicator">decision recorded</small>}{drafts[candidate.stableKey] && <small className="research-review-draft-indicator">local draft</small>}{candidate.nusConflict && <small className="research-review-danger">NUS quarantined</small>}</td></tr>)}</tbody></table>{!filtered.length && <p className="research-review-muted">No candidates match the current filter.</p>}</div></Card><Card className="research-review-detail-card">{selected ? <CandidateDetail candidate={selected} draft={drafts[selected.stableKey]} decisions={decisionHistory} ledgerEnabled={packet.decisionLedger.enabled} ledgerReason={packet.decisionLedger.reason} onSaveDraft={saveDraft} onClearDraft={() => clearDraft(selected.stableKey)} onPersistDecision={persistDecision}/> : <StatePanel title="Select a candidate" text="Choose a review row to inspect evidence and lineage."/>}</Card></div>
    <Card className="research-review-publication"><div><Eyebrow>SAFE IMPORT PREVIEW · PUBLICATION GATE</Eyebrow><h2>Nothing is eligible for catalogue import or publication yet.</h2><p>The preview preserves every blocker per candidate. It does not write to catalogue tables. All 71 candidates remain unverified, not import-ready and unpublished; owner review is required before any later release.</p></div><div className="research-review-publication-actions"><Button variant="secondary" disabled={!importPlan || !selected} onClick={() => setPreviewCandidateKey(selected?.stableKey ?? '')}>Preview selected candidate blockers</Button><Button variant="secondary" disabled title="Publication is locked until owner review and independent verification are complete."><LockKeyhole size={14}/> Publication locked</Button></div></Card>
    {selected && previewCandidateKey === selected.stableKey && importPlan && <section className="research-review-import-preview" aria-live="polite"><div><Eyebrow>NON-WRITING IMPORT PREVIEW · {selected.stableKey}</Eyebrow><h3>Blocked transitions</h3></div><ul>{importPlan.records.find((item) => item.stableKey === selected.stableKey)?.blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}</ul><p>database_written=false · import_performed=false · publication_performed=false</p></section>}
  </main>;
}
