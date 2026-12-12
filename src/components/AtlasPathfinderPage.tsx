import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronRight, Clock3, ExternalLink, LockKeyhole, Play, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { AtlasButton, AtlasCard, AtlasEvidence } from './atlas-ui';
import './atlas-pathfinder.css';

type StageStatus = 'not_started' | 'in_progress' | 'completed' | 'blocked';
type Stage = { key: string; number: number; title: string; objective: string; why: string; needs: string; documents: string; route?: string; resource?: string; status: StageStatus | null };
type Milestone = { milestone_key: string | null; status: StageStatus };
const chapterDefinitions = [{ number: '01', title: 'Discover your direction', from: 1, to: 4 }, { number: '02', title: 'Explore and compare', from: 5, to: 8 }, { number: '03', title: 'Build your plan', from: 9, to: 12 }, { number: '04', title: 'Apply and depart', from: 13, to: 16 }];
const journeyCurve = 'M45 210 C115 210 165 58 245 62 C335 66 405 198 500 198 C595 198 675 62 755 62 C850 62 900 198 970 198';
const journeyNodes = [[45,210],[100,184],[165,128],[245,62],[315,73],[380,128],[445,176],[500,198],[560,192],[630,158],[690,96],[755,62],[810,65],[865,106],[920,164],[970,198]] as const;
const stageDefinitions: Omit<Stage, 'status'>[] = [
  { key: 'pathfinder.stage.01', number: 1, title: 'Discover goals & destinations', objective: 'Clarify what you want to study and where you might go.', why: 'A clear question makes later research more focused.', needs: 'A direction, not a final decision.', documents: 'None yet.', route: '/app/profile' },
  { key: 'pathfinder.stage.02', number: 2, title: 'Select education level', objective: 'Choose the education level that frames your search.', why: 'Entry requirements differ significantly by level.', needs: 'Current study status and intended level.', documents: 'Academic history when available.', route: '/app/profile' },
  { key: 'pathfinder.stage.03', number: 3, title: 'Choose subject direction', objective: 'Turn an interest into a researchable subject area.', why: 'Subject language helps compare programmes consistently.', needs: 'A subject or broad field.', documents: 'None required.', route: '/app/profile' },
  { key: 'pathfinder.stage.04', number: 4, title: 'Build academic profile', objective: 'Keep education, results and goals in one private account.', why: 'The same context can support CV and eligibility preparation.', needs: 'Education, institution and graduation details.', documents: 'Transcripts are optional and private.', route: '/app/profile' },
  { key: 'pathfinder.stage.05', number: 5, title: 'Understand requirements', objective: 'Read criteria with source links and unknowns visible.', why: 'A missing requirement should remain a question, not a guess.', needs: 'An official programme source.', documents: 'Requirements checklist.', route: '/app/pathfinder/matcher' },
  { key: 'pathfinder.stage.06', number: 6, title: 'Plan language & standardised tests', objective: 'Record test status and prepare the next test action.', why: 'Test requirements can affect timing and eligibility context.', needs: 'Your test type and score when available.', documents: 'Score report if you choose to store it.', route: '/app/tests' },
  { key: 'pathfinder.stage.07', number: 7, title: 'Discover universities', objective: 'Search published university records when reviewed data exists.', why: 'The institution context matters beyond a programme title.', needs: 'Destination and study direction.', documents: 'None required.', route: '/app/universities' },
  { key: 'pathfinder.stage.08', number: 8, title: 'Compare programmes', objective: 'Place pathways side by side before narrowing your focus.', why: 'Trade-offs are easier to see when the same fields are together.', needs: 'Two or more published records.', documents: 'Comparison notes.', route: '/app/compare' },
  { key: 'pathfinder.stage.09', number: 9, title: 'Explore scholarships & funding', objective: 'Review funding information with evidence attached.', why: 'Funding rules and cycles need their own verification trail.', needs: 'Funding preference and current cycle context.', documents: 'Scholarship checklist.', route: '/app/scholarships' },
  { key: 'pathfinder.stage.10', number: 10, title: 'Estimate total expenses', objective: 'Organize tuition, living and preparation assumptions.', why: 'A plan is stronger when costs are visible before an application.', needs: 'Currency and assumptions you control.', documents: 'Budget notes.', route: '/app/budget' },
  { key: 'pathfinder.stage.11', number: 11, title: 'Build an application timeline', objective: 'Put tasks and deadlines on a timeline you can revisit.', why: 'The next action is easier to protect when the date is visible.', needs: 'Official dates where available.', documents: 'Deadline checklist.', route: '/app/deadlines' },
  { key: 'pathfinder.stage.12', number: 12, title: 'Prepare academic CV', objective: 'Build an editable education-first CV.', why: 'A consistent source record reduces repeated data entry.', needs: 'Education, research and achievements.', documents: 'CV draft.', route: '/app/cv-studio' },
  { key: 'pathfinder.stage.13', number: 13, title: 'Prepare SOP & statements', objective: 'Draft and revise application writing without losing your voice.', why: 'Each application needs context, evidence and careful editing.', needs: 'Prompt, motivation and programme context.', documents: 'SOP or personal statement draft.', route: '/app/writing' },
  { key: 'pathfinder.stage.14', number: 14, title: 'Organize documents & references', objective: 'Keep application files, consent and missing items visible.', why: 'A missing document can block an otherwise ready application.', needs: 'A document checklist.', documents: 'Only upload what you intend to store.', route: '/app/documents' },
  { key: 'pathfinder.stage.15', number: 15, title: 'Submit & track applications', objective: 'Record your own submissions and next actions.', why: 'ProofPath organizes progress; you submit through official portals.', needs: 'Official portal and application dates.', documents: 'Submission record.', route: '/app/applications' },
  { key: 'pathfinder.stage.16', number: 16, title: 'Visa & pre-departure preparation', objective: 'Use official destination resources for steps beyond the workspace.', why: 'Immigration and departure rules belong to authorities, not a product guess.', needs: 'Destination and current official guidance.', documents: 'Authority-specific checklist.', resource: '/resources' },
];

function statusLabel(status: StageStatus | null) { return status === null ? 'Unavailable' : status === 'not_started' ? 'Not started' : status === 'in_progress' ? 'In progress' : status === 'completed' ? 'Completed' : 'Blocked'; }
function stageGuidance(stage: Stage) { return { action: stage.route ? `Open the supported ${stage.route.replace('/app/', '').replaceAll('/', ' ')} workflow and capture what you already know.` : 'Open the official Resource Centre and confirm the current authority guidance.', checklist: [stage.needs, stage.documents, 'Keep unknowns visible until the relevant source is checked.'], outcome: stage.status === 'completed' ? 'This milestone is marked complete in your private plan.' : 'A clearer next action, with no admission, funding or visa outcome implied.', tools: stage.route ? 'Linked ProofPath workflow' : 'Official Resource Centre' }; }

export function AtlasPathfinderPage() {
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [openChapters, setOpenChapters] = useState<Set<string>>(() => new Set(chapterDefinitions.map(chapter => chapter.number)));
  const routeRef = useRef<SVGSVGElement>(null);
  const [routeVisible, setRouteVisible] = useState(false);

  async function restoreMilestones() {
    setLoading(true);
    setLoadError('');
    try {
      const result = await api<{ milestones: Milestone[] }>('/pathfinder/milestones');
      if (!Array.isArray(result.milestones)) throw new Error('The saved milestone response was incomplete.');
      setMilestones(result.milestones);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not restore saved milestones.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void restoreMilestones(); }, []);
  useEffect(() => {
    const route = routeRef.current;
    if (!route) return;
    if (!('IntersectionObserver' in window)) { setRouteVisible(true); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setRouteVisible(true);
        observer.disconnect();
      }
    }, { threshold: 0.25 });
    observer.observe(route);
    return () => observer.disconnect();
  }, []);
  const stages = useMemo(() => stageDefinitions.map(stage => ({ ...stage, status: loading || loadError ? null : milestones.find(item => item.milestone_key === stage.key)?.status ?? 'not_started' })), [loadError, loading, milestones]);
  const stage = stages[selected];
  const completed = loading || loadError ? null : stages.filter(item => item.status === 'completed').length;
  const firstIncomplete = stages.findIndex(item => item.status !== 'completed');
  const activeStage = stages.findIndex(item => item.status === 'in_progress');
  const nextStage = stages.findIndex(item => item.status === 'not_started');
  const currentStage = activeStage >= 0 ? activeStage : nextStage;
  const routeProgress = loading || loadError ? 0 : Math.max(0, activeStage >= 0 ? activeStage : firstIncomplete < 0 ? 16 : firstIncomplete) / 16;

  async function updateStatus(status: StageStatus) {
    if (loading || loadError) return;
    setBusy(true);
    setNotice('');
    try {
      await api('/pathfinder/milestones', { method: 'POST', body: JSON.stringify({ milestoneKey: stage.key, title: stage.title, description: stage.objective, modulePath: stage.route?.startsWith('/app/') ? stage.route : '/app/pathfinder', sortOrder: stage.number, sourceUrl: stage.resource ? `${window.location.origin}${stage.resource}` : null, status }) });
      setMilestones(current => [...current.filter(item => item.milestone_key !== stage.key), { milestone_key: stage.key, status }]);
      setNotice(`Stage ${String(stage.number).padStart(2, '0')} marked ${statusLabel(status).toLowerCase()}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not save this stage.');
    } finally {
      setBusy(false);
    }
  }
  const guidance = stageGuidance(stage);
  return <div className="page-content atlas-pathfinder-page">
    <div className="page-heading atlas-pathfinder-heading">
      <div>
        <div className="atlas-pathfinder-eyebrow">PLAN · THE STUDENT PATHFINDER</div>
        <h1>Sixteen milestones.<br/>One direction forward.</h1>
        <p>A persisted, account-scoped plan that turns a study-abroad ambition into evidence-aware next actions. No stage is automatically complete.</p>
      </div>
      <div className="atlas-pathfinder-progress" aria-label="Saved Pathfinder progress">
        <strong>{completed === null ? '—' : `${completed}/16`}</strong>
        <span>{loading ? 'Restoring saved progress…' : loadError ? 'Saved progress unavailable' : 'stages completed'}</span>
        <div><i style={{ width: `${completed === null ? 0 : (completed / 16) * 100}%` }}/></div>
      </div>
    </div>
    {loadError && <div className="atlas-pathfinder-error" role="alert"><span>Saved milestone status could not be restored: {loadError}</span><button type="button" onClick={() => void restoreMilestones()} disabled={loading}>Retry</button></div>}
    {notice && <p className="atlas-pathfinder-notice" role="status">{notice}</p>}
    <section className="atlas-journey-map" aria-label="Student journey map">
      <div className="atlas-journey-map-heading"><div><span className="atlas-pathfinder-eyebrow">YOUR PROGRESS, SAVED TO YOUR ACCOUNT</span><h2>Journey Atlas</h2></div><p>Choose a milestone to see its next action and connected ProofPath tools.</p></div>
      <div className="atlas-journey-chapters" aria-hidden="true">{chapterDefinitions.map(chapter => <span key={chapter.number}><small>CHAPTER {chapter.number}</small><b>{chapter.title}</b></span>)}</div>
      <div className={`atlas-journey-route ${routeVisible ? 'is-in-view' : ''}`}>
        <svg ref={routeRef} viewBox="0 0 1000 260" role="img" aria-label={`Sixteen-stage journey route; ${completed === null ? 'saved progress is unavailable' : `${completed} stages completed`}`}>
          <defs><linearGradient id="atlas-journey-gradient" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#3D5AFE"/><stop offset="100%" stopColor="#0F9F91"/></linearGradient></defs>
          <path d={journeyCurve} pathLength={1} className="atlas-journey-route-base"/>
          <path d={journeyCurve} pathLength={1} className="atlas-journey-route-progress" style={{ strokeDasharray: `${routeVisible ? routeProgress : 0} 1` }}/>
        </svg>
        {stages.map((item, index) => {
          const [x, y] = journeyNodes[index];
          const isCurrent = currentStage === index;
          return <button key={item.key} type="button" className={`atlas-journey-node status-${item.status ?? 'unavailable'}${selected === index ? ' is-selected' : ''}${isCurrent ? ' is-current' : ''}${routeVisible ? ' is-visible' : ''}`} style={{ left: `${x / 10}%`, top: `${y / 2.6}%`, animationDelay: `${index * 35}ms` }} aria-label={`Stage ${String(item.number).padStart(2, '0')}: ${item.title}. ${statusLabel(item.status)}${isCurrent ? item.status === 'in_progress' ? '. Currently in progress' : '. Next recommended stage' : ''}`} aria-current={isCurrent ? 'step' : undefined} disabled={loading || !!loadError} onClick={() => setSelected(index)}><span>{item.status === 'completed' ? <Check size={14}/> : String(item.number).padStart(2, '0')}</span></button>;
        })}
      </div>
      <div className="atlas-journey-map-legend"><span><i className="is-complete"/> Completed</span><span><i className="is-current"/> Current or next</span><span><i className="is-upcoming"/> Upcoming</span><span><i className="is-blocked"/> Blocked</span></div>
    </section>
    <div className="atlas-pathfinder-layout">
      <AtlasCard className="atlas-stage-list" eyebrow="YOUR ROUTE" title="Four chapters">
        <div className="atlas-chapter-rail">{chapterDefinitions.map(chapter => {
          const isOpen = openChapters.has(chapter.number);
          return <div className="atlas-chapter-group" key={chapter.number}>
            <button type="button" className="atlas-chapter-heading" aria-expanded={isOpen} onClick={() => setOpenChapters(current => { const next = new Set(current); if (next.has(chapter.number)) next.delete(chapter.number); else next.add(chapter.number); return next; })}>
              <small>CHAPTER {chapter.number}</small><strong>{chapter.title}</strong><span>{String(chapter.from).padStart(2, '0')}—{String(chapter.to).padStart(2, '0')}</span><ChevronRight size={14} aria-hidden="true"/>
            </button>
            {isOpen && <div className="atlas-stage-list-body">{stages.slice(chapter.from - 1, chapter.to).map((item, offset) => {
              const index = chapter.from - 1 + offset;
              return <button type="button" key={item.key} className={selected === index ? 'is-selected' : ''} onClick={() => setSelected(index)}>
                <span className={`atlas-stage-number status-${item.status ?? 'unavailable'}`}>{item.status === 'completed' ? <Check size={13}/> : String(item.number).padStart(2, '0')}</span>
                <span><b>{item.title}</b><small>{statusLabel(item.status)}</small></span><ChevronRight size={15}/>
              </button>;
            })}</div>}
          </div>;
        })}</div>
      </AtlasCard>
      <section className="atlas-stage-detail" aria-live="polite">
        <div className="atlas-stage-detail-top">
          <span className="atlas-pathfinder-eyebrow">STAGE {String(stage.number).padStart(2, '0')} / 16 · {stage.number === 1 ? 'DISCOVER' : stage.number === 8 ? 'COMPARE' : stage.number === 16 ? 'DEPART' : 'WAYPOINT'}</span>
          <AtlasEvidence tone={stage.status === 'completed' ? 'verified' : stage.status === 'blocked' ? 'review' : stage.status === 'in_progress' ? 'pending' : 'neutral'}>{statusLabel(stage.status)}</AtlasEvidence>
        </div>
        {loading && <p className="atlas-stage-loading" role="status">Restoring your saved milestones…</p>}
        <h2>{stage.title}</h2><p className="atlas-stage-objective">{stage.objective}</p>
        <div className="atlas-stage-facts"><div><small>WHY IT MATTERS</small><p>{stage.why}</p></div><div><small>WHAT YOU NEED</small><p>{stage.needs}</p></div><div><small>DOCUMENTS</small><p>{stage.documents}</p></div><div><small>PREPARATION TIME</small><p>Not estimated in current evidence.</p></div></div>
        <div className="atlas-stage-guidance-grid"><article><h3>WHAT TO DO NEXT</h3><p>{guidance.action}</p></article><article><h3>PRACTICAL CHECKLIST</h3><ul>{guidance.checklist.map(item => <li key={item}>{item}</li>)}</ul></article><article><h3>YOU WILL HAVE</h3><p>{guidance.outcome}</p></article><article><h3>RELATED TOOL</h3><p>{guidance.tools}</p></article></div>
        <div className="atlas-stage-actions">
          {stage.route && <Link className="button button-secondary" to={stage.route}>Open supported workflow <ChevronRight size={14}/></Link>}
          {stage.resource && <Link className="button button-secondary" to={stage.resource}>Open official resources <ExternalLink size={14}/></Link>}
          <button type="button" className="button button-primary" disabled={busy || loading || !!loadError} onClick={() => void updateStatus(stage.status === 'completed' ? 'not_started' : 'completed')}>{stage.status === 'completed' ? <><RotateCcw size={14}/> Reopen stage</> : <><Check size={14}/> Mark complete</>}</button>
        </div>
        <div className="atlas-stage-progress-actions"><button type="button" onClick={() => void updateStatus('in_progress')} disabled={busy || loading || !!loadError || stage.status === 'in_progress'}><Play size={13}/> Mark in progress</button><button type="button" onClick={() => void updateStatus('blocked')} disabled={busy || loading || !!loadError || stage.status === 'blocked'}><LockKeyhole size={14}/> Mark blocked</button></div>
        <div className="atlas-stage-next"><ChevronRight size={14}/> Next action is guidance, not an admission, funding or visa decision.</div>
        <p className="atlas-stage-boundary"><Clock3 size={13}/> Status is saved to your account through the existing Pathfinder milestone API. It does not represent an admission, funding or visa decision.</p>
      </section>
    </div>
    <div className="atlas-pathfinder-legacy-link"><span>Need the existing preference matcher?</span><Link to="/app/pathfinder/matcher">Open the saved preferences and published-match flow <ChevronRight size={14}/></Link></div>
  </div>;
}
