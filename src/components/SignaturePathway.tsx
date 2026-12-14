import { useState } from 'react';
import { ArrowRight, Building2, Check, CircleDashed, GraduationCap, ShieldCheck, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { pathfinderStageDefinitions } from '../lib/pathfinderStages';
import './signature-pathway.css';

type Audience = 'student' | 'agency' | 'institution';
type StepState = 'connected' | 'guidance' | 'unavailable';
type JourneyStep = { number: number; title: string; purpose: string; action: string; material: string; route?: string; state: StepState };
type Journey = { label: string; description: string; icon: typeof GraduationCap; cta: string; route: string; boundary: string; steps: JourneyStep[] };

const studentSteps: JourneyStep[] = pathfinderStageDefinitions.map((stage) => ({
  number: stage.number,
  title: stage.title,
  purpose: stage.objective,
  action: stage.needs,
  material: stage.documents,
  route: stage.route ?? stage.resource,
  state: stage.route ? 'connected' : 'guidance',
}));

const agencySteps: JourneyStep[] = [
  { number: 1, title: 'Create a team workspace', purpose: 'Set up a private place for agency membership and student coordination.', action: 'Create an agency workspace from the signed-in workspace page.', material: 'Organization name and workspace type.', route: '/app/workspaces', state: 'connected' },
  { number: 2, title: 'Invite the team', purpose: 'Add colleagues with role-aware workspace membership.', action: 'Create an invitation; the current service requires a separate manual handoff.', material: 'Invitee email and intended role.', route: '/app/workspaces', state: 'connected' },
  { number: 3, title: 'Assign a counsellor', purpose: 'Connect a student member to an authorized counsellor.', action: 'Use the workspace assignment control.', material: 'Workspace membership and assignment choice.', route: '/app/workspaces', state: 'connected' },
  { number: 4, title: 'Work from student consent', purpose: 'Students control whether selected planning fields are shared.', action: 'The student grants or withdraws specific sharing scopes.', material: 'Only the scopes the adult student chooses; private document contents are excluded.', route: '/app/workspaces', state: 'connected' },
  { number: 5, title: 'Review a shared planning summary', purpose: 'Authorized agency members can view only the permitted, consented summary.', action: 'Open a student summary after valid consent is active.', material: 'Account-scoped planning fields; no private file contents.', route: '/app/workspaces', state: 'connected' },
  { number: 6, title: 'Manage leads, follow-ups and CRM reporting', purpose: 'A lead pipeline, follow-up task queue and CRM reports are not in the backend connected to this worktree.', action: 'This workflow needs the agency CRM API before it can be used.', material: 'No lead records are displayed or created here.', state: 'unavailable' },
];

const institutionSteps: JourneyStep[] = [
  { number: 1, title: 'Create an institution workspace', purpose: 'Create a role-aware organization workspace for staff.', action: 'Create an institution workspace from the signed-in workspace page.', material: 'Organization name and workspace type.', route: '/app/workspaces', state: 'connected' },
  { number: 2, title: 'Invite colleagues', purpose: 'Manage team invitations and workspace membership.', action: 'Create an invitation; the current service requires a separate manual handoff.', material: 'Invitee email and intended role.', route: '/app/workspaces', state: 'connected' },
  { number: 3, title: 'Review membership activity', purpose: 'Authorized workspace managers can review team membership and workspace events.', action: 'Open the workspace activity view.', material: 'Workspace events only; no applicant records.', route: '/app/workspaces', state: 'connected' },
  { number: 4, title: 'Manage programmes and requirements', purpose: 'Institution programme editing and requirements management are not connected to this workspace.', action: 'This workflow needs institution administration APIs.', material: 'No programme changes are made here.', state: 'unavailable' },
  { number: 5, title: 'Review enquiries, applicants and decisions', purpose: 'Institution enquiries, admission decisions and reporting are not connected to this workspace.', action: 'This workflow needs institution operations APIs.', material: 'No applicant records or decisions are shown here.', state: 'unavailable' },
];

const journeys: Record<Audience, Journey> = {
  student: {
    label: 'Student',
    description: 'A 16-stage study pathway from goal setting to official departure guidance. Its stage definitions are shared with the authenticated Pathfinder.',
    icon: GraduationCap,
    cta: 'Open Student Pathfinder',
    route: '/app/pathfinder',
    boundary: 'This public preview does not load personal status. Your milestone state is saved and shown only inside your signed-in account.',
    steps: studentSteps,
  },
  agency: {
    label: 'Agency & counsellors',
    description: 'The connected workspace supports membership, invitations, assignments and consent-scoped student summaries. The CRM pipeline is not connected in this worktree.',
    icon: Users,
    cta: 'Open Agency Workspace',
    route: '/app/workspaces',
    boundary: 'Student summaries require active, specific consent from an adult-classified student. The current invitation service does not send email.',
    steps: agencySteps,
  },
  institution: {
    label: 'Institutions',
    description: 'The connected institution experience is a role-aware workspace foundation for staff membership and activity.',
    icon: Building2,
    cta: 'Open Institution Workspace',
    route: '/app/workspaces',
    boundary: 'Programme administration, enquiries, applicant decisions and reporting are unavailable until institution APIs are connected.',
    steps: institutionSteps,
  },
};

const audienceOrder: Audience[] = ['student', 'agency', 'institution'];

function stateLabel(state: StepState) {
  if (state === 'connected') return 'Connected workspace capability';
  if (state === 'guidance') return 'Official resource guidance';
  return 'Unavailable in this build';
}

export function SignaturePathway() {
  const [audience, setAudience] = useState<Audience>('student');
  const [selected, setSelected] = useState(0);
  const journey = journeys[audience];
  const step = journey.steps[selected] ?? journey.steps[0];

  function selectAudience(next: Audience) {
    setAudience(next);
    setSelected(0);
  }

  return (
    <section className="atlas-signature-pathway" id="journey" aria-labelledby="atlas-signature-title">
      <div className="atlas-signature-head">
        <span className="atlas-public-eyebrow">THE PROOFPATH PATHWAY SYSTEM</span>
        <h2 id="atlas-signature-title">Every goal deserves<br /><em>a clear pathway.</em></h2>
        <p>Three connected journeys, mapped to what the current product can do. Select a stage to see its purpose and next action.</p>
      </div>

      <div className="atlas-signature-tabs" role="tablist" aria-label="Choose a pathway">
        {audienceOrder.map((item, index) => {
          const Icon = journeys[item].icon;
          return <button key={item} id={`signature-tab-${item}`} type="button" role="tab" aria-selected={audience === item} aria-controls="signature-panel" tabIndex={audience === item ? 0 : -1} onClick={() => selectAudience(item)} onKeyDown={(event) => {
            const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
            if (!direction && event.key !== 'Home' && event.key !== 'End') return;
            event.preventDefault();
            const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? audienceOrder.length - 1 : (index + direction + audienceOrder.length) % audienceOrder.length;
            const next = audienceOrder[nextIndex];
            selectAudience(next);
            document.getElementById(`signature-tab-${next}`)?.focus();
          }}><Icon size={16} aria-hidden="true" /><span>{journeys[item].label}</span><ArrowRight size={14} aria-hidden="true" /></button>;
        })}
      </div>

      <div className="atlas-signature-panel" id="signature-panel" role="tabpanel" aria-labelledby={`signature-tab-${audience}`} tabIndex={0}>
        <div className="atlas-signature-rail-wrap">
          <div className="atlas-signature-orbit" aria-hidden="true"><span /><i /><b /></div>
          <div className="atlas-signature-rail-head"><span>JOURNEY MAP · {journey.label.toUpperCase()}</span><small>Stage {String(step.number).padStart(2, '0')} / {String(journey.steps.length).padStart(2, '0')}</small></div>
          <div className="atlas-signature-rail" role="tablist" aria-label={`${journey.label} pathway stages`}>
            {journey.steps.map((item, index) => <button key={item.number} type="button" role="tab" id={`signature-step-${audience}-${item.number}`} aria-selected={selected === index} aria-controls="signature-detail" tabIndex={selected === index ? 0 : -1} className={selected === index ? 'is-selected' : ''} onClick={() => setSelected(index)} onKeyDown={(event) => {
              const direction = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 0;
              if (!direction && event.key !== 'Home' && event.key !== 'End') return;
              event.preventDefault();
              const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? journey.steps.length - 1 : (index + direction + journey.steps.length) % journey.steps.length;
              setSelected(nextIndex);
              document.getElementById(`signature-step-${audience}-${journey.steps[nextIndex].number}`)?.focus();
            }}><span className="atlas-signature-node">{item.state === 'guidance' ? <CircleDashed size={12} aria-hidden="true" /> : String(item.number).padStart(2, '0')}</span><span className="atlas-signature-step-name">{item.title}</span><span className={`atlas-signature-step-state state-${item.state}`}>{item.state === 'unavailable' ? 'Unavailable' : item.state === 'guidance' ? 'Guidance' : 'Available'}</span></button>)}
          </div>
        </div>

        <article className="atlas-signature-detail" id="signature-detail" role="tabpanel" aria-labelledby={`signature-step-${audience}-${step.number}`} tabIndex={0}>
          <div className="atlas-signature-detail-top"><span>{journey.label.toUpperCase()} · STAGE {String(step.number).padStart(2, '0')}</span><span className={`atlas-signature-state state-${step.state}`}>{step.state === 'connected' ? <Check size={13} aria-hidden="true" /> : <ShieldCheck size={13} aria-hidden="true" />}{stateLabel(step.state)}</span></div>
          <h3 id="signature-step-title">{step.title}</h3>
          <p className="atlas-signature-purpose">{step.purpose}</p>
          <div className="atlas-signature-action"><small>NEXT USEFUL ACTION</small><p>{step.action}</p></div>
          <div className="atlas-signature-evidence"><small>PLANNING MATERIAL</small><p>{step.material}</p></div>
          {step.route ? <Link className="atlas-signature-cta" to={step.route}>{step.state === 'guidance' ? 'Open official resources' : 'Open this workflow'} <ArrowRight size={15} aria-hidden="true" /></Link> : <span className="atlas-signature-unavailable"><ShieldCheck size={14} aria-hidden="true" />Unavailable until the required backend workflow is connected.</span>}
          <p className="atlas-signature-boundary"><ShieldCheck size={14} aria-hidden="true" />{journey.boundary}</p>
        </article>
      </div>
    </section>
  );
}
