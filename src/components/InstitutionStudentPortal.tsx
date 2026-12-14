import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Building2, RefreshCw, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { Button, Eyebrow, StatePanel } from './ui';
import './institution-student-portal.css';

type Programme = {
  id: string; title: string; award_level: string | null; subject_area: string | null; campus: string | null;
  intake: string | null; duration_text: string | null; teaching_language: string | null;
  tuition_amount: string | null; tuition_currency: string | null; application_deadline: string | null;
  source_url: string | null; verification_status: 'institution_entered_unverified';
};
type Enquiry = {
  id: string; programme_id: string; programme_title: string | null; message: string; status: string;
  application_status: string | null; created_at: string; updated_at: string;
};
type StudentWorkspace = {
  programmes: Programme[]; enquiries: Enquiry[]; externalApplicationSubmissionEnabled: false;
};

const displayStatus = (value: string) => value.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());

export function InstitutionStudentPortal({ workspaceId, workspaceName, canEnquire }: { workspaceId: string; workspaceName: string; canEnquire: boolean }) {
  const [data, setData] = useState<StudentWorkspace | null>(null);
  const [programmeId, setProgrammeId] = useState('');
  const [message, setMessage] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    const result = await api<StudentWorkspace>(`/workspaces/${workspaceId}/institution/student`);
    setData(result);
    setProgrammeId(current => result.programmes.some(programme => programme.id === current) ? current : result.programmes[0]?.id ?? '');
  }

  useEffect(() => { let cancelled = false; void api<StudentWorkspace>(`/workspaces/${workspaceId}/institution/student`).then(result => { if (!cancelled) { setData(result); setProgrammeId(result.programmes[0]?.id ?? ''); } }).catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Institution information could not be loaded.'); }); return () => { cancelled = true; }; }, [workspaceId]);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const result = await api<{ idempotent: boolean }>(`/workspaces/${workspaceId}/institution/student/enquiries`, { method: 'POST', body: JSON.stringify({ programmeId, message, consent }) });
      await load(); setMessage(''); setConsent(false); setNotice(result.idempotent ? 'Your active enquiry is already recorded for this programme.' : 'Your enquiry is recorded. The institution’s response and any admission stage are not managed by an external application portal here.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Your enquiry could not be sent.'); }
    finally { setBusy(false); }
  }

  return <section className="institution-student" aria-labelledby="institution-student-title">
    <header className="institution-student__header"><div><Eyebrow>STUDENT INSTITUTION PORTAL</Eyebrow><h3 id="institution-student-title">Ask {workspaceName} about a programme</h3><p>Send a private enquiry and track the workspace status attached to your account.</p></div><Building2 size={20}/></header>
    <div className="institution-student__notice"><ShieldCheck size={17}/><p>Organization and programme details are institution-entered and not verified by ProofPath. Sending an enquiry shares your account name, email, selected programme and message with this workspace. It does not submit an official application. No email or external message is sent by ProofPath.</p></div>
    {error && <p className="institution-student__message is-error" role="alert">{error}</p>}{notice && <p className="institution-student__message" role="status">{notice}</p>}
    {!data ? <StatePanel tone="loading" title="Loading institution information" text="Checking programmes and your enquiry status…"/> : <>
      <div className="institution-student__section-title"><div><h4>Programmes accepting enquiries</h4><p>These are private workspace listings, not ProofPath catalogue records.</p></div><Button variant="secondary" disabled={busy} onClick={() => void load().catch(e => setError(e instanceof Error ? e.message : 'Refresh failed.'))}><RefreshCw size={14}/> Refresh</Button></div>
      {data.programmes.length ? <div className="institution-student__programme-grid">{data.programmes.map(programme => <article className="institution-student__programme" key={programme.id}><h5>{programme.title}</h5><p>{[programme.award_level,programme.subject_area,programme.campus,programme.intake].filter(Boolean).join(' · ') || 'No additional details supplied'}</p><small>Institution entered · not verified by ProofPath{programme.tuition_amount && programme.tuition_currency ? ` · ${programme.tuition_currency} ${programme.tuition_amount}` : ''}{programme.application_deadline ? ` · stated deadline ${programme.application_deadline}` : ''}</small>{programme.source_url && <a href={programme.source_url} target="_blank" rel="noreferrer">Open the institution-provided source reference</a>}</article>)}</div> : <StatePanel title="No programmes accepting enquiries" text="This workspace has not listed any currently open enquiry programmes."/>}
      {data.programmes.length > 0 && <form className="institution-student__form" onSubmit={submit}>
        <label>Programme<select required value={programmeId} onChange={event => setProgrammeId(event.target.value)}><option value="" disabled>Select a programme</option>{data.programmes.map(programme => <option value={programme.id} key={programme.id}>{programme.title}</option>)}</select></label>
        <label>Message to the institution <span>Optional · 1,200 characters maximum</span><textarea rows={4} maxLength={1200} value={message} onChange={event => setMessage(event.target.value)} placeholder="Ask a question about the institution-entered programme details."/></label>
        {canEnquire ? <label className="institution-student__consent"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)}/><span>I am 18 or older and agree that {workspaceName} may receive my account name, email, selected programme and message to respond to this enquiry.</span></label> : <p className="institution-student__age-note">Submitting this enquiry is unavailable because this account does not have an 18+ age classification.</p>}
        <Button disabled={busy || !canEnquire || !consent || !programmeId}>Send enquiry <ArrowRight size={14}/></Button>
      </form>}
      <section className="institution-student__tracking"><div className="institution-student__section-title"><div><h4>Your enquiry and workspace status</h4><p>Only enquiries you sent through this portal are shown. Admission status is internal workspace tracking, not an external submission or decision.</p></div></div>{data.enquiries.length ? <div className="institution-student__enquiries">{data.enquiries.map(enquiry => <article key={enquiry.id}><div><h5>{enquiry.programme_title ?? 'Programme details no longer available'}</h5><small>Sent {new Date(enquiry.created_at).toLocaleString()}</small>{enquiry.message && <p>{enquiry.message}</p>}</div><dl><div><dt>Enquiry status</dt><dd>{displayStatus(enquiry.status)}</dd></div>{enquiry.application_status && <div><dt>Internal admission tracking</dt><dd>{displayStatus(enquiry.application_status)}</dd></div>}</dl></article>)}</div> : <p className="institution-student__empty">You have not sent an enquiry to this workspace.</p>}</section>
    </>}
  </section>;
}
