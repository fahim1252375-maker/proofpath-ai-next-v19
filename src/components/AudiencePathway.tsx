import { useState } from 'react';
import { ArrowRight, Building2, Check, GraduationCap, ShieldCheck, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import './audience-pathway.css';

type Audience = 'student' | 'agency' | 'institution';

type PathwayStep = {
  title: string;
  description: string;
  capability: string;
  available: boolean;
};

type Pathway = {
  label: string;
  title: string;
  description: string;
  icon: typeof GraduationCap;
  status: string;
  route: string;
  cta: string;
  steps: PathwayStep[];
  boundary?: string;
};

const pathways: Record<Audience, Pathway> = {
  student: {
    label: 'For students',
    title: 'A study plan that moves with you.',
    description: 'Set your direction, research published options and keep preparation milestones in one private account.',
    icon: GraduationCap,
    status: 'Connected to the student workspace',
    route: '/app/pathfinder',
    cta: 'Open Student Pathfinder',
    steps: [
      { title: 'Set your direction', description: 'Record your level, interests and destinations as your research takes shape.', capability: 'Profile & Pathfinder', available: true },
      { title: 'Research real options', description: 'Explore the published catalogue and keep missing evidence visible.', capability: 'Universities · programmes · scholarships', available: true },
      { title: 'Compare and prepare', description: 'Use comparison, tests, budget, CV, writing and document tools as needed.', capability: 'Student planning tools', available: true },
      { title: 'Track your next step', description: 'Save Pathfinder milestone status to your own authenticated account.', capability: 'Persisted 16-stage journey', available: true },
    ],
  },
  agency: {
    label: 'For agencies',
    title: 'Support students with consent and clarity.',
    description: 'Coordinate an agency team, assign counsellors and view only the student information they have chosen to share.',
    icon: Users,
    status: 'Agency workspace API connected',
    route: '/app/workspaces',
    cta: 'Open agency workspace',
    steps: [
      { title: 'Create an agency workspace', description: 'Set up a private workspace with owner and manager permissions.', capability: 'Workspace membership', available: true },
      { title: 'Invite your team', description: 'Invite counsellors and students with role-based membership.', capability: 'Invitation API · manual handoff', available: true },
      { title: 'Assign counsellors', description: 'Connect a student member with an authorised counsellor.', capability: 'Counsellor assignment', available: true },
      { title: 'Work from consent', description: 'A student can choose which planning scopes to share and withdraw consent later.', capability: 'Scoped consent · no document contents', available: true },
    ],
    boundary: 'Invitation emails are not sent by the current workspace service. Sharing student information requires the student’s explicit consent.',
  },
  institution: {
    label: 'For institutions',
    title: 'A clear foundation for your team.',
    description: 'Create an institution workspace, invite colleagues and review membership activity with role-aware access.',
    icon: Building2,
    status: 'Generic institution workspace available',
    route: '/app/workspaces',
    cta: 'Open institution workspace',
    steps: [
      { title: 'Create an institution workspace', description: 'Keep organization membership inside an authenticated workspace.', capability: 'Workspace foundation', available: true },
      { title: 'Invite colleagues', description: 'Use the existing invitation and membership-role controls.', capability: 'Invitation API · manual handoff', available: true },
      { title: 'Review team activity', description: 'Authorized workspace managers can review recent workspace events.', capability: 'Role-protected activity', available: true },
      { title: 'Programme and admissions tools', description: 'Programme management, enquiries and admissions workflows are not connected to this workspace yet.', capability: 'Not available in this build', available: false },
    ],
    boundary: 'The institution workspace is a general membership foundation. It does not currently provide institution-specific catalogue, enquiry or admissions management.',
  },
};

const audienceOrder: Audience[] = ['student', 'agency', 'institution'];

export function AudiencePathway() {
  const [audience, setAudience] = useState<Audience>('student');
  const [stepIndex, setStepIndex] = useState(0);
  const pathway = pathways[audience];
  const step = pathway.steps[stepIndex];

  function selectAudience(nextAudience: Audience) {
    setAudience(nextAudience);
    setStepIndex(0);
  }

  return (
    <section className="atlas-audience-section" id="audiences" aria-labelledby="atlas-audience-title">
      <div className="atlas-audience-intro">
        <span className="atlas-public-eyebrow">ONE PLATFORM · DISTINCT PATHWAYS</span>
        <h2 id="atlas-audience-title">Three perspectives.<br /><em>One connected ecosystem.</em></h2>
        <p>Explore the experience for each audience. Live capabilities are labelled against the connected workspace; unfinished workflows stay clearly marked.</p>
      </div>

      <div className="atlas-audience-tabs" role="tablist" aria-label="Choose an audience pathway">
        {audienceOrder.map((item, index) => {
          const Icon = pathways[item].icon;
          return (
            <button
              key={item}
              type="button"
              role="tab"
              id={`audience-tab-${item}`}
              aria-selected={audience === item}
              aria-controls="audience-pathway-panel"
              tabIndex={audience === item ? 0 : -1}
              className={audience === item ? 'is-selected' : ''}
              onClick={() => selectAudience(item)}
              onKeyDown={(event) => {
                const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
                const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? audienceOrder.length - 1 : (index + direction + audienceOrder.length) % audienceOrder.length;
                if (!direction && event.key !== 'Home' && event.key !== 'End') return;
                event.preventDefault();
                const nextAudience = audienceOrder[nextIndex];
                selectAudience(nextAudience);
                document.getElementById(`audience-tab-${nextAudience}`)?.focus();
              }}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{pathways[item].label}</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          );
        })}
      </div>

      <div
        id="audience-pathway-panel"
        className="atlas-audience-panel"
        role="tabpanel"
        aria-labelledby={`audience-tab-${audience}`}
        tabIndex={0}
      >
        <div className="atlas-audience-preview" aria-live="polite">
          <div className="atlas-audience-preview-top">
            <span><ShieldCheck size={14} aria-hidden="true" /> PRODUCT PATHWAY</span>
            <span className="atlas-audience-preview-index">{String(stepIndex + 1).padStart(2, '0')} / {String(pathway.steps.length).padStart(2, '0')}</span>
          </div>
          <div className="atlas-audience-orbit atlas-audience-orbit-one" aria-hidden="true" />
          <div className="atlas-audience-orbit atlas-audience-orbit-two" aria-hidden="true" />
          <div className="atlas-audience-route" aria-hidden="true">
            {pathway.steps.map((item, index) => <span key={item.title} className={`${index <= stepIndex ? 'is-reached' : ''} ${index === stepIndex ? 'is-current' : ''}`} />)}
          </div>
          <div className="atlas-audience-focus">
            <span className="atlas-audience-focus-kicker">{pathway.label.toUpperCase()} · NEXT WAYPOINT</span>
            <h3>{step.title}</h3>
            <p>{step.description}</p>
            <div className="atlas-audience-capability">
              <span className={step.available ? 'is-available' : 'is-pending'}>{step.available ? <Check size={14} aria-hidden="true" /> : null}{step.available ? 'Available' : 'Not connected'}</span>
              <strong>{step.capability}</strong>
            </div>
          </div>
          <div className="atlas-audience-preview-foot">
            <span>{pathway.status}</span>
            <span>Preview step {stepIndex + 1} of {pathway.steps.length}</span>
          </div>
        </div>

        <div className="atlas-audience-detail">
          <span className="atlas-public-eyebrow">{pathway.label.toUpperCase()}</span>
          <h3>{pathway.title}</h3>
          <p>{pathway.description}</p>
          <ol className="atlas-audience-step-list" aria-label={`${pathway.label} steps`}>
            {pathway.steps.map((item, index) => (
              <li key={item.title}>
                <button type="button" aria-current={stepIndex === index ? 'step' : undefined} onClick={() => setStepIndex(index)}>
                  <span className={`atlas-audience-step-number ${stepIndex === index ? 'is-current' : ''}`}>{String(index + 1).padStart(2, '0')}</span>
                  <span className="atlas-audience-step-copy"><strong>{item.title}</strong><small>{item.capability}</small></span>
                  {stepIndex === index && <span className="atlas-audience-step-marker" aria-label="Selected step"><Check size={13} aria-hidden="true" /></span>}
                </button>
              </li>
            ))}
          </ol>
          {pathway.boundary && <p className="atlas-audience-boundary"><ShieldCheck size={15} aria-hidden="true" />{pathway.boundary}</p>}
          <Link className="atlas-audience-cta" to={pathway.route}>{pathway.cta}<ArrowRight size={15} aria-hidden="true" /></Link>
        </div>
      </div>
    </section>
  );
}
