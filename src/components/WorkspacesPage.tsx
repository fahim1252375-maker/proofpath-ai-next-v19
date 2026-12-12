import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, Building2, Check, Copy, Eye, Plus, ShieldCheck, Users, X } from 'lucide-react';
import { useAuth } from '../auth';
import { api } from '../lib/api';
import { Button, Card, Eyebrow, Field, StatePanel } from './ui';
import './workspaces.css';

type WorkspaceRole = 'owner' | 'manager' | 'counsellor' | 'analyst' | 'student';
type Workspace = { id: string; name: string; type: 'agency' | 'institution'; status: 'active' | 'suspended' | 'closed'; membership_role: WorkspaceRole };
type Member = { user_id: string; email: string; display_name: string; role: WorkspaceRole; status: string; counsellor_user_id?: string | null };
type Invite = { id: string; email: string; role: WorkspaceRole; status: string; expires_at: string };
type ConsentNotice = { version: string; text: string; sha256: string; scopes: string[] };
type Consent = { active: boolean; scopes: string[]; id?: string };
type WorkspaceEvent = { id: string; event_type: string; target_type: string; created_at: string };
const scopeLabels: Record<string, string> = { profile_summary: 'Profile summary', applications: 'Application plan', tasks: 'Tasks and dates', document_status: 'Document categories and counts', pathfinder_progress: 'Pathfinder progress' };
const roleLabels: Record<WorkspaceRole, string> = { owner: 'Owner', manager: 'Manager', counsellor: 'Counsellor', analyst: 'Analyst', student: 'Student' };

export function WorkspacesPage() {
  const { user } = useAuth();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<'agency' | 'institution'>('agency');
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invite[]>([]);
  const [events, setEvents] = useState<WorkspaceEvent[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [email, setEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'manager' | 'counsellor' | 'analyst' | 'student'>('counsellor');
  const [issuedInvite, setIssuedInvite] = useState<{ id: string; token: string } | null>(null);
  const [noticeDoc, setNoticeDoc] = useState<ConsentNotice | null>(null);
  const [consent, setConsent] = useState<Consent>({ active: false, scopes: [] });
  const [selectedScopes, setSelectedScopes] = useState<string[]>([]);
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const [joinWorkspaceId, setJoinWorkspaceId] = useState('');
  const [joinInvitationId, setJoinInvitationId] = useState('');
  const [joinToken, setJoinToken] = useState('');

  const selected = useMemo(() => workspaces.find(w => w.id === selectedId) ?? null, [workspaces, selectedId]);
  const adultSharingEligible = user?.age_band === '18_plus';

  async function loadWorkspaces(preferredId?: string) {
    const result = await api<{ workspaces: Workspace[] }>('/workspaces');
    setWorkspaces(result.workspaces);
    setSelectedId(current => preferredId && result.workspaces.some(w => w.id === preferredId) ? preferredId : current && result.workspaces.some(w => w.id === current) ? current : result.workspaces[0]?.id ?? '');
  }

  useEffect(() => {
    void loadWorkspaces().catch(e => setError(e instanceof Error ? e.message : 'Could not load workspaces.')).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selected) {
      setMembers([]); setInvitations([]); setEvents([]); setCanManage(false); setNoticeDoc(null); setConsent({ active: false, scopes: [] });
      return;
    }
    if (selected.status !== 'active') {
      setMembers([]); setInvitations([]); setEvents([]); setCanManage(false); setNoticeDoc(null);
      setError(selected.status === 'closed' ? 'This workspace is closed and cannot be used.' : 'This workspace is suspended.');
      return;
    }
    setError(''); setNotice(''); setSummary(null); setIssuedInvite(null);
    let cancelled = false;
    void (async () => {
      const requests: Promise<unknown>[] = [
        api<{ members: Member[] }>(`/workspaces/${selected.id}/members`),
        api<{ invitations: Invite[] }>(`/workspaces/${selected.id}/invitations`),
        api<{ events: WorkspaceEvent[] }>(`/workspaces/${selected.id}/events`),
      ];
      const [memberResult, inviteResult, eventResult] = await Promise.allSettled(requests);
      if (cancelled) return;
      if (memberResult.status === 'fulfilled') { setMembers((memberResult.value as { members: Member[] }).members); setCanManage(true); }
      else { setMembers([]); setCanManage(false); }
      setInvitations(inviteResult.status === 'fulfilled' ? (inviteResult.value as { invitations: Invite[] }).invitations : []);
      setEvents(eventResult.status === 'fulfilled' ? (eventResult.value as { events: WorkspaceEvent[] }).events : []);
      if (selected.membership_role === 'student') {
        const [n, c] = await Promise.all([
          api<ConsentNotice>(`/workspaces/${selected.id}/student/consent/notice`),
          api<{ consent: Consent }>(`/workspaces/${selected.id}/student/consent`),
        ]);
        if (!cancelled) { setNoticeDoc(n); setConsent(c.consent); setSelectedScopes(c.consent.scopes ?? []); }
      }
    })().catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Workspace details could not be loaded.'); });
    return () => { cancelled = true; };
  }, [selected?.id, selected?.status, selected?.membership_role]);

  async function createWorkspace(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const result = await api<{ workspace: Workspace }>('/workspaces', { method: 'POST', body: JSON.stringify({ name, type }) });
      setName(''); await loadWorkspaces(result.workspace.id); setNotice('Workspace created. Organization status is not verified by ProofPath.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not create workspace.'); }
    finally { setBusy(false); }
  }

  async function sendInvite(e: FormEvent) {
    e.preventDefault(); if (!selected) return;
    setBusy(true); setError(''); setNotice(''); setIssuedInvite(null);
    try {
      const result = await api<{ invitation: { id: string }; inviteToken: string; delivery: { emailSent: boolean } }>(`/workspaces/${selected.id}/invitations`, { method: 'POST', body: JSON.stringify({ email, role: inviteRole }) });
      setIssuedInvite({ id: result.invitation.id, token: result.inviteToken }); setEmail('');
      const updated = await api<{ invitations: Invite[] }>(`/workspaces/${selected.id}/invitations`); setInvitations(updated.invitations);
      setNotice(result.delivery.emailSent ? 'Invitation sent.' : 'Invitation created. No email was sent; share the token securely with the invited person.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not create invitation.'); }
    finally { setBusy(false); }
  }

  async function acceptInvitation(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const result = await api<{ membershipRole: WorkspaceRole }>(`/workspaces/${joinWorkspaceId}/invitations/${joinInvitationId}/accept`, { method: 'POST', body: JSON.stringify({ token: joinToken }) });
      setJoinToken(''); setJoinInvitationId(''); setJoinWorkspaceId(''); await loadWorkspaces(joinWorkspaceId); setNotice(`Invitation accepted as ${roleLabels[result.membershipRole]}.`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not accept invitation.'); }
    finally { setBusy(false); }
  }

  async function saveConsent(action: 'grant' | 'withdraw') {
    if (!selected || !noticeDoc) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await api<{ consent: Consent }>(`/workspaces/${selected.id}/student/consent`, { method: 'POST', body: JSON.stringify(action === 'grant' ? { action, scopes: selectedScopes, noticeVersion: noticeDoc.version, noticeSha256: noticeDoc.sha256 } : { action }) });
      setConsent(result.consent); setNotice(action === 'grant' ? 'Your selected sharing scopes are active.' : 'Sharing consent has been withdrawn. Workspace access stops after this request completes.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not update sharing consent.'); }
    finally { setBusy(false); }
  }

  async function showSummary(studentId: string) {
    if (!selected) return; setError(''); setSummary(null);
    try { const result = await api<{ summary: Record<string, unknown> }>(`/workspaces/${selected.id}/students/${studentId}/summary`); setSummary(result.summary); }
    catch (e) { setError(e instanceof Error ? e.message : 'Student summary is unavailable.'); }
  }

  async function assign(studentId: string, counsellorUserId: string) {
    if (!selected) return; setBusy(true); setError('');
    try { await api(`/workspaces/${selected.id}/students/${studentId}/assignment`, { method: 'PUT', body: JSON.stringify({ counsellorUserId: counsellorUserId || null }) }); setNotice('Counsellor assignment updated.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not update assignment.'); }
    finally { setBusy(false); }
  }

  async function revoke(invitationId: string) {
    if (!selected) return; setBusy(true); setError('');
    try { await api(`/workspaces/${selected.id}/invitations/${invitationId}`, { method: 'DELETE' }); setInvitations(v => v.map(i => i.id === invitationId ? { ...i, status: 'revoked' } : i)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not revoke invitation.'); }
    finally { setBusy(false); }
  }

  const counsellors = members.filter(m => m.role === 'counsellor' && m.status === 'active');
  const students = members.filter(m => m.role === 'student');

  return <main className="page-content workspaces-page">
    <div className="page-heading"><div><Eyebrow>AGENCY & INSTITUTION WORKSPACES</Eyebrow><h1>Shared planning, with choice.</h1><p>Membership does not grant student data access. Sharing starts only when an adult student chooses specific scopes.</p></div><ShieldCheck size={24}/></div>
    {error && <div className="inline-notice inline-notice--error" role="alert">{error}</div>}{notice && <div className="inline-notice" role="status">{notice}</div>}
    {loading ? <StatePanel tone="loading" title="Loading workspaces" text="Checking your workspace memberships…"/> : <>
      <div className="workspace-hub-grid">
        <Card className="workspace-hub-create"><div className="card-heading"><div><Eyebrow>START A WORKSPACE</Eyebrow><h2>Plan with your organization</h2></div><Building2 size={19}/></div><form onSubmit={createWorkspace} className="workspace-create-form"><Field label="Workspace name" value={name} onChange={e=>setName(e.target.value)} placeholder="Your agency or institution" required minLength={2} maxLength={160}/><label className="field"><span>Workspace type</span><select value={type} onChange={e=>setType(e.target.value as 'agency'|'institution')}><option value="agency">Agency</option><option value="institution">Institution</option></select></label><Button disabled={busy||!name.trim()}><Plus size={15}/> Create workspace</Button></form><p className="workspace-muted">Creating a workspace does not verify the organization or establish a ProofPath partnership.</p></Card>
        <Card className="workspace-hub-list"><div className="card-heading"><div><Eyebrow>YOUR MEMBERSHIPS</Eyebrow><h2>Workspaces</h2></div><Users size={19}/></div>{workspaces.length ? <div className="workspace-list">{workspaces.map(w=><button key={w.id} className={`workspace-list-item ${w.id===selectedId?'is-selected':''}`} onClick={()=>setSelectedId(w.id)}><span className="workspace-list-icon"><Building2 size={16}/></span><span><strong>{w.name}</strong><small>{w.type==='agency'?'Agency':'Institution'} · {roleLabels[w.membership_role]}</small></span><em className={`workspace-state workspace-state--${w.status}`}>{w.status}</em></button>)}</div> : <p className="workspace-muted">You are not a member of an organization workspace yet.</p>}</Card>
      </div>
      <Card className="workspace-join-card"><div><Eyebrow>HAVE AN INVITATION?</Eyebrow><h2>Join a workspace</h2><p>Enter the invitation details shared by a workspace owner or manager. Your membership will not share personal study information.</p></div><form className="workspace-join-form" onSubmit={acceptInvitation}><Field label="Workspace ID" value={joinWorkspaceId} onChange={e=>setJoinWorkspaceId(e.target.value)} required/><Field label="Invitation ID" value={joinInvitationId} onChange={e=>setJoinInvitationId(e.target.value)} required/><Field label="Invitation token" value={joinToken} onChange={e=>setJoinToken(e.target.value)} required minLength={32}/><Button disabled={busy}>Accept invitation <ArrowRight size={15}/></Button></form></Card>
      {selected && <Card className="workspace-detail-card"><div className="card-heading"><div><Eyebrow>{selected.type==='agency'?'AGENCY WORKSPACE':'INSTITUTION WORKSPACE'}</Eyebrow><h2>{selected.name}</h2></div><span className={`workspace-state workspace-state--${selected.status}`}>{selected.status}</span></div><p className="workspace-muted">Your role: {roleLabels[selected.membership_role]} · Organization verification: not verified by ProofPath · Student data access: consent and role controlled</p><div className="workspace-id-line"><small>Workspace ID</small><code>{selected.id}</code><button className="icon-button" onClick={()=>void navigator.clipboard?.writeText(selected.id)} aria-label="Copy workspace ID"><Copy size={14}/></button></div>
        {selected.membership_role==='student' && noticeDoc && <section className="workspace-consent"><div className="card-heading"><div><Eyebrow>YOUR SHARING CHOICES</Eyebrow><h3>Review before you share</h3></div><ShieldCheck size={18}/></div><p>{noticeDoc.text}</p><div className="workspace-scope-list">{noticeDoc.scopes.map(scope=><label key={scope}><input type="checkbox" checked={selectedScopes.includes(scope)} disabled={consent.active||!adultSharingEligible} onChange={e=>setSelectedScopes(v=>e.target.checked?[...v,scope]:v.filter(x=>x!==scope))}/><span>{scopeLabels[scope]??scope}</span></label>)}</div>{!adultSharingEligible&&<p className="workspace-muted">Sharing is unavailable because this account does not have an adult age classification. Unknown and under-18 accounts cannot grant consent.</p>}<p className="workspace-consent-state" role="status">Sharing status: <strong>{consent.active?'Active for selected scopes':'Not sharing'}</strong></p><div className="workspace-actions">{!consent.active&&<Button disabled={busy||!adultSharingEligible||!selectedScopes.length} onClick={()=>void saveConsent('grant')}><Check size={14}/> Confirm selected scopes</Button>}{consent.active&&<Button variant="secondary" disabled={busy} onClick={()=>void saveConsent('withdraw')}><X size={14}/> Withdraw sharing consent</Button>}</div></section>}
        {canManage && <div className="workspace-manager-grid"><section><div className="card-heading"><div><Eyebrow>MEMBERS</Eyebrow><h3>Workspace team</h3></div></div>{members.length?<div className="workspace-member-list">{members.map(m=><article key={m.user_id} className="workspace-member"><div><strong>{m.display_name||m.email}</strong><small>{m.email} · {roleLabels[m.role]} · {m.status}</small></div>{m.role==='student'&&selected.type==='agency'&&<div className="workspace-member-actions"><label><span className="sr-only">Assign counsellor for {m.display_name||m.email}</span><select disabled={busy} defaultValue={m.counsellor_user_id??''} onChange={e=>void assign(m.user_id,e.target.value)}><option value="">No counsellor assigned</option>{counsellors.map(c=><option key={c.user_id} value={c.user_id}>{c.display_name||c.email}</option>)}</select></label><Button variant="secondary" onClick={()=>void showSummary(m.user_id)}><Eye size={14}/> Consent-based view</Button></div>}</article>)}</div>:<p className="workspace-muted">No members found.</p>}</section>
          <section><div className="card-heading"><div><Eyebrow>INVITE WITH A ROLE</Eyebrow><h3>Add a teammate</h3></div></div><form className="workspace-invite-form" onSubmit={sendInvite}><Field label="Account email" type="email" value={email} onChange={e=>setEmail(e.target.value)} required/><label className="field"><span>Workspace role</span><select value={inviteRole} onChange={e=>setInviteRole(e.target.value as typeof inviteRole)}>{(selected.membership_role==='owner'?['manager','counsellor','analyst','student']:['counsellor','analyst','student']).map(r=><option value={r} key={r}>{roleLabels[r as WorkspaceRole]}</option>)}</select></label><Button disabled={busy||!email.trim()}>Create invitation <ArrowRight size={14}/></Button></form>{issuedInvite&&<div className="workspace-issued-token"><strong>Share this invitation once</strong><small>Invitation ID: {issuedInvite.id}</small><code>{issuedInvite.token}</code><p>ProofPath stored only the token hash. Email was not sent.</p></div>}
            <div className="workspace-invitations">{invitations.filter(i=>i.status==='pending').map(i=><div key={i.id}><span>{i.email}<small>{roleLabels[i.role]} · expires {new Date(i.expires_at).toLocaleDateString()}</small></span><button className="text-button" disabled={busy} onClick={()=>void revoke(i.id)}>Revoke</button></div>)}</div>
          </section></div>}
        {summary&&<section className="workspace-shared-summary"><div className="card-heading"><div><Eyebrow>CONSENTED STUDENT VIEW</Eyebrow><h3>Shared planning details</h3></div></div><p>Only active consent scopes are included. Document files, private notes, Copilot conversations and reviewer data are excluded.</p><pre>{JSON.stringify(summary,null,2)}</pre></section>}
        {canManage&&events.length>0&&<details className="workspace-event-log"><summary>Recent workspace audit events ({events.length})</summary><ul>{events.map(event=><li key={event.id}><code>{event.event_type}</code><span>{event.target_type}</span><time>{new Date(event.created_at).toLocaleString()}</time></li>)}</ul></details>}
      </Card>}
    </>}
  </main>;
}
