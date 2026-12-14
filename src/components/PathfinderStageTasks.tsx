import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CalendarDays, Check, ChevronDown, CircleHelp, Clock3, Download, Link2, RotateCcw, TriangleAlert } from 'lucide-react';
import { api } from '../lib/api';
import { buildPathfinderCalendar, pathfinderCalendarFilename, type PathfinderCalendarTask } from '../lib/pathfinderCalendar';
import './pathfinder-tasks.css';

type Task = PathfinderCalendarTask & {
  user_id: string;
  stage_order: number;
  description: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  prerequisites: Array<{ id: string; stage_key: string; title: string; status: string }>;
  is_available: boolean;
  evidence_document: VaultDocument | null;
};
type VaultDocument = { id: string; file_name: string; category: string; size_bytes: number; expires_at: string | null; created_at: string };
type TaskEvent = { id: number; event_type: string; from_status: string | null; to_status: string | null; changes: Record<string, unknown>; created_at: string };
type Draft = { title: string; description: string; priority: 'low' | 'normal' | 'high'; dueDate: string; evidenceTitle: string; evidenceUrl: string; evidenceDocumentId: string; dependsOnTaskIds: string[] };
const emptyDraft = (): Draft => ({ title: '', description: '', priority: 'normal', dueDate: '', evidenceTitle: '', evidenceUrl: '', evidenceDocumentId: '', dependsOnTaskIds: [] });
const statusLabel: Record<Task['status'], string> = { not_started: 'Not started', in_progress: 'In progress', completed: 'Completed', blocked: 'Blocked', cancelled: 'Cancelled' };
const visaPreparationPrompts = [
  { title: 'Find the current official immigration guidance', description: 'Identify the official authority for your intended destination. Record its current guidance and any relevant dates only after checking the source. This prompt does not determine a visa category or your eligibility.' },
  { title: 'Record official visa application steps that apply to me', description: 'Use the responsible authority’s current instructions to record any application steps, forms, deadlines, or fees that apply to your situation. Leave details unknown until the official source confirms them.' },
  { title: 'Check which institution documents I may need', description: 'Confirm directly with the institution and relevant authority which admission or enrolment documents, if any, are needed for your process. Do not treat this reminder as a document requirement.' },
  { title: 'Check whether an appointment or identity step applies', description: 'Review current authority guidance for any appointment, biometrics, or identity check that applies to you. Record only confirmed steps and their official dates.' },
  { title: 'Review official financial evidence guidance', description: 'Check the responsible authority’s current guidance for any financial evidence relevant to your application. Do not infer an amount, currency, account history, or sponsor rule.' },
  { title: 'Plan my verified pre-departure and arrival questions', description: 'Confirm relevant travel, arrival, health, accommodation, and orientation details with official authorities and your institution. These topics may not all apply; this reminder does not establish a requirement.' },
];

export function PathfinderStageTasks({ stageKey, stageTitle }: { stageKey: string; stageTitle: string }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [vaultDocuments, setVaultDocuments] = useState<VaultDocument[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Draft>(emptyDraft());
  const [events, setEvents] = useState<Record<string, TaskEvent[]>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    try {
      const [result, vault] = await Promise.all([
        api<{ tasks: Task[] }>('/pathfinder/tasks'),
        api<{ documents: VaultDocument[] }>('/pathfinder/tasks/documents'),
      ]);
      setTasks(result.tasks);
      setVaultDocuments(vault.documents);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load your Pathfinder tasks.');
    } finally { setLoading(false); }
  }

  useEffect(() => { setLoading(true); void load(); }, [stageKey]);
  const stageTasks = useMemo(() => tasks.filter(task => task.stage_key === stageKey), [stageKey, tasks]);
  const earlierTasks = useMemo(() => {
    const order = Number(stageKey.match(/\.(\d{2})$/)?.[1] ?? 0);
    return tasks.filter(task => task.stage_order <= order && task.status !== 'cancelled');
  }, [stageKey, tasks]);
  const activeTasks = stageTasks.filter(task => task.status !== 'cancelled');
  const completedTasks = activeTasks.filter(task => task.status === 'completed').length;
  const calendarTasks = tasks.filter(task => task.due_date && task.status !== 'cancelled');

  async function createTask(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      await api('/pathfinder/tasks', { method: 'POST', body: JSON.stringify({ ...draft, stageKey, dueDate: draft.dueDate || null, evidenceTitle: draft.evidenceDocumentId ? null : draft.evidenceTitle.trim() || null, evidenceUrl: draft.evidenceDocumentId ? null : draft.evidenceUrl.trim() || null, evidenceDocumentId: draft.evidenceDocumentId || null }) });
      setDraft(emptyDraft()); setNotice('Task saved to this stage.'); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save this task.'); }
    finally { setBusy(false); }
  }

  async function updateTask(task: Task, status: Task['status']) {
    setBusy(true); setError(''); setNotice('');
    try { await api(`/pathfinder/tasks/${task.id}`, { method: 'PATCH', body: JSON.stringify({ status }) }); setNotice(`Task ${statusLabel[status].toLowerCase()}.`); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update this task.'); }
    finally { setBusy(false); }
  }

  function editTask(task: Task) {
    setEditingId(task.id);
    setEditDraft({ title: task.title, description: task.description, priority: task.priority, dueDate: task.due_date?.slice(0, 10) ?? '', evidenceTitle: task.evidence_title ?? '', evidenceUrl: task.evidence_url ?? '', evidenceDocumentId: task.evidence_document?.id ?? '', dependsOnTaskIds: [] });
    setError('');
  }

  async function saveTaskEdit(event: FormEvent, taskId: string) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      await api(`/pathfinder/tasks/${taskId}`, { method: 'PATCH', body: JSON.stringify({ title: editDraft.title, description: editDraft.description, priority: editDraft.priority, dueDate: editDraft.dueDate || null, evidenceTitle: editDraft.evidenceDocumentId ? null : editDraft.evidenceTitle.trim() || null, evidenceUrl: editDraft.evidenceDocumentId ? null : editDraft.evidenceUrl.trim() || null, evidenceDocumentId: editDraft.evidenceDocumentId || null }) });
      setEditingId(null); setNotice('Task details updated and added to history.'); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update this task.'); }
    finally { setBusy(false); }
  }

  async function showHistory(taskId: string) {
    setError('');
    try { const result = await api<{ events: TaskEvent[] }>(`/pathfinder/tasks/${taskId}/events`); setEvents(current => ({ ...current, [taskId]: result.events })); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load task history.'); }
  }

  function exportCalendar() {
    const url = URL.createObjectURL(new Blob([buildPathfinderCalendar(calendarTasks)], { type: 'text/calendar;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = pathfinderCalendarFilename(); link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice('Dated Pathfinder tasks downloaded as an iCalendar file.');
  }

  async function addVisaPreparationPrompt(prompt: typeof visaPreparationPrompts[number]) {
    if (stageTasks.some(task => task.title === prompt.title && task.status !== 'cancelled')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api('/pathfinder/tasks', { method: 'POST', body: JSON.stringify({ stageKey, title: prompt.title, description: prompt.description, priority: 'normal', dueDate: null, evidenceTitle: null, evidenceUrl: null, evidenceDocumentId: null, dependsOnTaskIds: [] }) });
      setNotice('Optional planning prompt added. It is not a confirmed requirement; add your own official source and dates after checking them.');
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not add this planning prompt.'); }
    finally { setBusy(false); }
  }

  function taskAction(task: Task) {
    if (task.status === 'completed') return { label: 'Reopen task', status: 'in_progress' as const, icon: <RotateCcw size={13}/> };
    if (task.status === 'cancelled') return { label: 'Restore task', status: 'not_started' as const, icon: <RotateCcw size={13}/> };
    if (!task.is_available) return null;
    if (task.status === 'not_started' || task.status === 'blocked') return { label: task.status === 'blocked' ? 'Resume task' : 'Start task', status: 'in_progress' as const, icon: <Clock3 size={13}/> };
    return { label: 'Mark complete', status: 'completed' as const, icon: <Check size={13}/> };
  }

  return <section className="pathfinder-stage-tasks" aria-label={`${stageTitle} tasks`}>
    <div className="pathfinder-task-heading"><div><span className="atlas-pathfinder-eyebrow">SAVED TO YOUR ACCOUNT</span><h3>Stage tasks</h3></div><div className="pathfinder-task-heading-actions"><span>{completedTasks}/{activeTasks.length} complete</span><button type="button" onClick={exportCalendar} disabled={!calendarTasks.length} aria-label="Download dated tasks as a calendar file"><Download size={13}/> Calendar</button></div></div>
    <p className="pathfinder-task-policy">Tasks are private planning records. Prerequisites must be completed before a dependent task can start. Linked URLs and vault files are student-provided evidence, not ProofPath verification. Vault files stay private and are not copied into tasks.</p>
    {error && <p className="pathfinder-task-message is-error" role="alert">{error}</p>}
    {notice && <p className="pathfinder-task-message" role="status">{notice}</p>}
    {stageKey === 'pathfinder.stage.16' && <section className="pathfinder-visa-planner" aria-labelledby="pathfinder-visa-planner-title"><div><span className="atlas-pathfinder-eyebrow">OPTIONAL · STUDENT-OWNED · NOT LEGAL ADVICE</span><h4 id="pathfinder-visa-planner-title">Visa & pre-departure prompts</h4><p>These general reminders are not destination-specific requirements. Use current official authority and institution sources to decide what applies. ProofPath does not determine eligibility, send reminders, submit visa applications, or confirm completion.</p><a href="/resources">Open the Official Resource Centre</a></div><ul>{visaPreparationPrompts.map(prompt => { const added = stageTasks.some(task => task.title === prompt.title && task.status !== 'cancelled'); return <li key={prompt.title}><div><strong>{prompt.title}</strong><small>{prompt.description}</small></div><button type="button" disabled={busy || added} onClick={() => void addVisaPreparationPrompt(prompt)}>{added ? 'Added to my plan' : 'Add to my tasks'}</button></li>; })}</ul></section>}
    {loading ? <p className="pathfinder-task-empty" role="status">Loading saved stage tasks…</p> : stageTasks.length ? <div className="pathfinder-task-list">{stageTasks.map(task => {
      const action = taskAction(task);
      return <article className={`pathfinder-task-card task-${task.status}`} key={task.id}>
        <div className="pathfinder-task-main"><span className={`pathfinder-task-priority priority-${task.priority}`}>{task.priority} priority</span><h4>{task.title}</h4>{task.description && <p>{task.description}</p>}</div>
        <div className="pathfinder-task-meta"><span className={`pathfinder-task-state state-${task.status}`}>{statusLabel[task.status]}</span>{task.due_date && <span><CalendarDays size={12}/> Due {new Date(`${task.due_date.slice(0, 10)}T00:00:00`).toLocaleDateString()}</span>}{task.prerequisites.length > 0 && <span><Link2 size={12}/> Depends on {task.prerequisites.map(item => `${item.title} (${statusLabel[item.status as Task['status']] ?? item.status})`).join(', ')}</span>}</div>
        {task.evidence_url && <a className="pathfinder-task-evidence" href={task.evidence_url} target="_blank" rel="noopener noreferrer"><Link2 size={12}/>{task.evidence_title || 'Open evidence reference'} <span>· student-provided</span></a>}
        {task.evidence_document && <div className="pathfinder-task-evidence is-private"><Link2 size={12}/><span className="pathfinder-task-evidence-name">{task.evidence_document.file_name}</span><span>· private Document Vault file</span></div>}
        <div className="pathfinder-task-actions">{!task.is_available && task.status !== 'completed' && task.status !== 'cancelled' && <span className="pathfinder-task-dependency-note"><TriangleAlert size={13}/> Complete prerequisites to unlock this task.</span>}{action && <button type="button" onClick={() => void updateTask(task, action.status)} disabled={busy||!task.is_available&&action.status==='in_progress'}>{action.icon}{action.label}</button>}{['not_started','in_progress'].includes(task.status) && <button type="button" onClick={() => void updateTask(task,'blocked')} disabled={busy}>Mark blocked</button>}{['not_started','in_progress','blocked'].includes(task.status) && <button type="button" onClick={() => void updateTask(task,'cancelled')} disabled={busy}>Cancel task</button>}<button type="button" onClick={() => editingId === task.id ? setEditingId(null) : editTask(task)} aria-expanded={editingId === task.id}>{editingId === task.id ? 'Close editor' : 'Edit details'}</button><button type="button" className="pathfinder-task-history-toggle" onClick={() => void showHistory(task.id)} aria-expanded={Boolean(events[task.id])}><CircleHelp size={13}/> History <ChevronDown size={12}/></button></div>
        {editingId === task.id && <form className="pathfinder-task-form pathfinder-task-edit-form" onSubmit={event => void saveTaskEdit(event,task.id)}><h4>Edit task details</h4><label className="field"><span>Edit task title</span><input required minLength={2} maxLength={180} value={editDraft.title} onChange={event => setEditDraft(current => ({ ...current,title:event.target.value }))}/></label><label className="field"><span>Edit details</span><textarea rows={2} maxLength={1200} value={editDraft.description} onChange={event => setEditDraft(current => ({ ...current,description:event.target.value }))}/></label><div className="pathfinder-task-form-grid"><label className="field"><span>Edit priority</span><select value={editDraft.priority} onChange={event => setEditDraft(current => ({ ...current,priority:event.target.value as Draft['priority'] }))}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></label><label className="field"><span>Edit due date</span><input type="date" value={editDraft.dueDate} onChange={event => setEditDraft(current => ({ ...current,dueDate:event.target.value }))}/></label></div><details className="pathfinder-task-evidence-form"><summary>Edit evidence source</summary><p className="pathfinder-task-evidence-help">Choose a private file from your vault or provide a student-supplied HTTPS reference.</p>{vaultDocuments.length > 0 && <label className="field"><span>Private Document Vault file</span><select value={editDraft.evidenceDocumentId} onChange={event => setEditDraft(current => ({ ...current,evidenceDocumentId:event.target.value,evidenceTitle:'',evidenceUrl:'' }))}><option value="">No vault file</option>{vaultDocuments.map(document => <option key={document.id} value={document.id}>{document.file_name} · {document.category}</option>)}</select></label>}<label className="field"><span>Edit reference title</span><input maxLength={240} value={editDraft.evidenceTitle} onChange={event => setEditDraft(current => ({ ...current,evidenceTitle:event.target.value,evidenceDocumentId:'' }))}/></label><label className="field"><span>Edit HTTPS URL</span><input type="url" value={editDraft.evidenceUrl} onChange={event => setEditDraft(current => ({ ...current,evidenceUrl:event.target.value,evidenceDocumentId:'' }))}/></label></details><button type="submit" disabled={busy}>{busy?'Saving…':'Save task changes'}</button></form>}
        {events[task.id] && <ol className="pathfinder-task-history">{events[task.id].map(item => <li key={item.id}><b>{item.event_type.replaceAll('.', ' ')}</b><time>{new Date(item.created_at).toLocaleString()}</time><span>{item.from_status && item.to_status ? `${statusLabel[item.from_status as Task['status']]} → ${statusLabel[item.to_status as Task['status']]}` : 'Task created'}</span></li>)}</ol>}
      </article>;
    })}</div> : <p className="pathfinder-task-empty">No tasks saved for this stage. Add a personal checklist item below; nothing is marked complete automatically.</p>}
    <form className="pathfinder-task-form" onSubmit={event => void createTask(event)}>
      <h4>Add a task to {stageTitle}</h4>
      <label className="field"><span>Task title</span><input required minLength={2} maxLength={180} value={draft.title} onChange={event => setDraft(current => ({ ...current, title: event.target.value }))}/></label>
      <label className="field"><span>Details</span><textarea rows={2} maxLength={1200} value={draft.description} onChange={event => setDraft(current => ({ ...current, description: event.target.value }))} placeholder="Optional next steps"/></label>
      <div className="pathfinder-task-form-grid"><label className="field"><span>Priority</span><select value={draft.priority} onChange={event => setDraft(current => ({ ...current, priority: event.target.value as Draft['priority'] }))}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></label><label className="field"><span>Due date</span><input type="date" value={draft.dueDate} onChange={event => setDraft(current => ({ ...current, dueDate: event.target.value }))}/></label></div>
      {earlierTasks.length > 0 && <fieldset className="pathfinder-task-prerequisites"><legend>Prerequisite tasks (optional)</legend>{earlierTasks.map(task => <label key={task.id}><input type="checkbox" checked={draft.dependsOnTaskIds.includes(task.id)} onChange={event => setDraft(current => ({ ...current, dependsOnTaskIds: event.target.checked ? [...current.dependsOnTaskIds, task.id] : current.dependsOnTaskIds.filter(id => id !== task.id) }))}/><span>{task.title}<small>{task.stage_key.slice(-2)} · {statusLabel[task.status]}</small></span></label>)}</fieldset>}
      <details className="pathfinder-task-evidence-form"><summary>Add evidence (optional)</summary><p className="pathfinder-task-evidence-help">Choose a private vault file or provide a student-supplied HTTPS reference. Files remain in your vault.</p>{vaultDocuments.length > 0 && <label className="field"><span>Private Document Vault file</span><select value={draft.evidenceDocumentId} onChange={event => setDraft(current => ({ ...current,evidenceDocumentId:event.target.value,evidenceTitle:'',evidenceUrl:'' }))}><option value="">No vault file</option>{vaultDocuments.map(document => <option key={document.id} value={document.id}>{document.file_name} · {document.category}</option>)}</select></label>}<label className="field"><span>Reference title</span><input maxLength={240} value={draft.evidenceTitle} onChange={event => setDraft(current => ({ ...current, evidenceTitle: event.target.value,evidenceDocumentId:'' }))}/></label><label className="field"><span>HTTPS URL</span><input type="url" value={draft.evidenceUrl} onChange={event => setDraft(current => ({ ...current, evidenceUrl: event.target.value,evidenceDocumentId:'' }))} placeholder="https://…"/></label></details>
      <button type="submit" disabled={busy||loading}>{busy?'Saving…':'Save task'}</button>
    </form>
  </section>;
}
