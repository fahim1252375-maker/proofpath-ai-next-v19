import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Clock3, Send } from 'lucide-react';
import { useAuth } from '../auth';
import { api } from '../lib/api';
import { Button, Card, Eyebrow } from './ui';
import './catalogue-corrections.css';

type RecordType = 'university' | 'program' | 'scholarship';
type IssueType = 'incorrect_information' | 'broken_official_source' | 'outdated_information' | 'conflicting_information';
type PublicStatus = 'not_reported' | 'under_review' | 'reviewed';
type ReportHistory = { event_type: string; from_status: string | null; to_status: string; created_at: string };
type MyReport = { id: string; issue_type: IssueType; field_name: string | null; explanation: string; status: string; submitted_at: string; history: ReportHistory[] };
type SourceChoice = { id: string; title: string; url: string; source_type: string };

const issueLabels: Record<IssueType, string> = {
  incorrect_information: 'Incorrect information',
  broken_official_source: 'Broken official source',
  outdated_information: 'Information may be outdated',
  conflicting_information: 'Conflicting information',
};
const correctionLabel = (status: string) => status === 'under_review' ? 'Under review' : status === 'reviewed' ? 'Reviewed' : 'No reports';

export function CatalogueCorrectionPanel({ recordType, recordId, sources, fields }: { recordType: RecordType; recordId: string; sources: SourceChoice[]; fields: string[] }) {
  const { user } = useAuth();
  const [publicStatus, setPublicStatus] = useState<PublicStatus>('not_reported');
  const [reports, setReports] = useState<MyReport[]>([]);
  const [issueType, setIssueType] = useState<IssueType>('incorrect_information');
  const [fieldName, setFieldName] = useState(fields[0] ?? '');
  const [sourceId, setSourceId] = useState('');
  const [explanation, setExplanation] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const fieldKey = fields.join('\u001f');

  useEffect(() => {
    setFieldName(fields[0] ?? '');
    setSourceId('');
    setExplanation('');
    setNotice('');
  }, [recordType, recordId, fieldKey]);

  const load = useCallback(async () => {
    const params = new URLSearchParams({ type: recordType, recordId });
    try {
      const result = await api<{ status: PublicStatus }>(`/catalogue/corrections/status?${params}`);
      setPublicStatus(result.status);
      if (user?.role === 'student') {
        const mine = await api<{ reports: MyReport[] }>(`/catalogue/corrections/mine?${params}`);
        setReports(mine.reports);
      } else setReports([]);
    } catch { setNotice('Correction status is temporarily unavailable.'); }
  }, [recordType, recordId, user?.id, user?.role]);
  useEffect(() => { void load(); }, [load]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setNotice('');
    try {
      await api('/catalogue/corrections', { method: 'POST', body: JSON.stringify({ recordType, recordId, issueType, fieldName: issueType === 'broken_official_source' ? null : fieldName, sourceId: sourceId || null, explanation }) });
      setExplanation(''); setNotice('Your report was sent for human review. The catalogue record has not changed.');
      await load();
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not submit the report.'); }
    finally { setBusy(false); }
  }

  const officialSources = sources.filter(source => source.source_type === 'official');
  const isBrokenSource = issueType === 'broken_official_source';
  return <Card className="catalog-correction-panel">
    <div className="card-heading"><div><Eyebrow>CATALOGUE CORRECTION</Eyebrow><h2>See something that needs review?</h2></div><AlertCircle size={18}/></div>
    <div className="correction-public-status" role="status"><span><Clock3 size={14}/>{correctionLabel(publicStatus)}</span><small>Public status only. Reporter details and explanations are private.</small></div>
    {user?.role === 'student' ? <>
      <form className="correction-form" onSubmit={submit}>
        <label className="field"><span>What should be reviewed?</span><select value={issueType} onChange={event => { setIssueType(event.target.value as IssueType); setSourceId(''); }}>{Object.entries(issueLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        {isBrokenSource ? <label className="field"><span>Official source</span><select required value={sourceId} onChange={event => setSourceId(event.target.value)}><option value="">Choose the source</option>{officialSources.map(source => <option key={source.id} value={source.id}>{source.title} · {source.url}</option>)}</select></label> : <label className="field"><span>Catalogue field</span>{fields.length ? <select required value={fieldName} onChange={event => setFieldName(event.target.value)}><option value="">Choose a field</option>{fields.map(field => <option key={field} value={field}>{field.replaceAll('_', ' ')}</option>)}</select> : <input required minLength={1} maxLength={120} value={fieldName} onChange={event => setFieldName(event.target.value)} placeholder="Name the field"/>}</label>}
        {!isBrokenSource && sources.length > 0 && <label className="field"><span>Related source (optional)</span><select value={sourceId} onChange={event => setSourceId(event.target.value)}><option value="">No specific source</option>{sources.map(source => <option key={source.id} value={source.id}>{source.title} · {source.source_type}</option>)}</select></label>}
        <label className="field"><span>Explain what needs checking</span><textarea required minLength={20} maxLength={2000} rows={4} value={explanation} onChange={event => setExplanation(event.target.value)} placeholder="Describe the issue and what the source appears to say."/><small>{explanation.length}/2000 characters · Do not include private documents or account credentials.</small></label>
        <Button disabled={busy || (isBrokenSource && officialSources.length === 0)}><Send size={14}/>{busy ? 'Submitting…' : 'Submit for review'}</Button>
        {isBrokenSource && officialSources.length === 0 && <small>No official source is attached to this record, so a broken-source report cannot be filed here.</small>}
      </form>
      {notice && <p className="inline-notice catalog-correction-notice" role="status">{notice}</p>}
      {reports.length > 0 && <section className="correction-own-reports"><h3>Your reports for this record</h3>{reports.map(report => <article key={report.id}><div><b>{issueLabels[report.issue_type]}</b><span>{report.field_name?.replaceAll('_', ' ') ?? 'Source report'} · {report.status.replaceAll('_', ' ')}</span><small>Submitted {new Date(report.submitted_at).toLocaleDateString()}</small></div><CheckCircle2 size={15}/>{report.history.length > 1 && <ol>{report.history.map((event, index) => <li key={`${event.to_status}-${index}`}>{event.to_status.replaceAll('_', ' ')} · {new Date(event.created_at).toLocaleDateString()}</li>)}</ol>}</article>)}</section>}
      <p className="catalog-caution">Submitting a correction does not change or publish a catalogue record. A reviewer must assess the evidence.</p>
    </> : <p className="catalog-caution">Correction reports are submitted by authenticated student accounts and reviewed by an administrator.</p>}
  </Card>;
}
