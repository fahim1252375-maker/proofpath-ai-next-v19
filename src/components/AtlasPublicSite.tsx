import { useEffect, useState, type ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, Check, ChevronRight, Compass, ExternalLink, FileText, Globe2, ListChecks, Menu, Scale, Search, ShieldCheck, Sparkles, WalletCards, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { usePageMetadata } from '../lib/seo';
import './atlas-public.css';

export function AtlasBrand({ compact = false }: { compact?: boolean }) {
  return <Link to="/" className="atlas-public-brand"><span className="atlas-public-mark">P</span><span><strong>PROOFPATH</strong>{!compact && <small>ATLAS · GLOBAL EDUCATION INTELLIGENCE</small>}</span></Link>;
}

export function AtlasPublicHeader() {
  const [open, setOpen] = useState(false); const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  const links = [['Product', '/product'], ['Students', '/for-students'], ['Universities', '/for-universities'], ['Pricing', '/pricing'], ['Catalogue', '/universities'], ['Trust', '/trust']];
  return <header className="atlas-public-header"><AtlasBrand/><nav className={`atlas-public-nav ${open ? 'is-open' : ''}`} aria-label="Public navigation">{links.map(([label, href]) => href.startsWith('#') ? location.pathname === '/' ? <a key={label} href={href} onClick={() => setOpen(false)}>{label}</a> : <Link key={label} to={`/${href}`} onClick={() => setOpen(false)}>{label}</Link> : <Link key={label} to={href} onClick={() => setOpen(false)}>{label}</Link>)}</nav><div className="atlas-public-actions"><Link className="atlas-public-signin" to="/login">Sign in</Link><Link className="atlas-public-cta atlas-public-cta-small" to="/register">Start your path <ArrowUpRight size={14}/></Link><button type="button" className="atlas-public-menu" aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? <X size={19}/> : <Menu size={19}/>}</button></div></header>;
}

export function AtlasPublicFooter() {
  return <footer className="atlas-public-footer"><div><AtlasBrand/><p>Research with context. Plan with care.</p></div><div className="atlas-footer-links"><div><small>EXPLORE</small><Link to="/product">Product</Link><Link to="/how-it-works">How it works</Link><Link to="/universities">Catalogue</Link><Link to="/scholarships">Scholarships</Link></div><div><small>PARTNERS</small><Link to="/for-universities">For universities</Link><Link to="/for-consultants">For consultants</Link><Link to="/pricing">Plans</Link><Link to="/book-demo">Book a demo</Link></div><div><small>TRUST & HELP</small><Link to="/trust">Trust and security</Link><Link to="/ai-architecture">AI architecture</Link><Link to="/faq">FAQ</Link><Link to="/docs">Product docs</Link></div></div><div className="atlas-footer-bottom"><span>© 2026 ProofPath AI · Atlas foundation</span><span>No admission or funding guarantees.</span></div></footer>;
}

type Stage = { number: number; title: string; description: string; route?: string; state: 'connected' | 'guidance' };
const stages: Stage[] = [
  { number: 1, title: 'Discover goals', description: 'Clarify the places, subjects and outcomes that matter to you.', route: '/app/pathfinder', state: 'connected' },
  { number: 2, title: 'Choose education level', description: 'Frame your search around undergraduate, graduate or research study.', route: '/app/pathfinder', state: 'connected' },
  { number: 3, title: 'Choose your subject', description: 'Turn broad interests into a direction you can research.', route: '/app/pathfinder', state: 'connected' },
  { number: 4, title: 'Build your profile', description: 'Keep education, goals and evidence in one private workspace.', route: '/app/profile', state: 'connected' },
  { number: 5, title: 'Understand requirements', description: 'Read criteria with source links and unknowns kept visible.', route: '/app/pathfinder', state: 'connected' },
  { number: 6, title: 'Plan tests', description: 'Organise language and standardised test preparation.', route: '/app/tests', state: 'connected' },
  { number: 7, title: 'Discover universities', description: 'Search published university records when reviewed data is available.', route: '/app/universities', state: 'connected' },
  { number: 8, title: 'Compare programmes', description: 'Place pathways side by side before choosing where to focus.', route: '/app/compare', state: 'connected' },
  { number: 9, title: 'Explore funding', description: 'Review scholarships and funding information with evidence attached.', route: '/app/scholarships', state: 'connected' },
  { number: 10, title: 'Estimate budget', description: 'Organise your own study budget and assumptions.', route: '/app/budget', state: 'connected' },
  { number: 11, title: 'Build a timeline', description: 'Keep tasks and deadlines visible across your application cycle.', route: '/app/deadlines', state: 'connected' },
  { number: 12, title: 'Build an academic CV', description: 'Prepare an editable, education-first CV in the workspace.', route: '/app/cv-studio', state: 'connected' },
  { number: 13, title: 'Write your SOP', description: 'Draft and revise application writing with source-aware guidance.', route: '/app/writing', state: 'connected' },
  { number: 14, title: 'Organise documents', description: 'Keep application files and consent boundaries clear.', route: '/app/documents', state: 'connected' },
  { number: 15, title: 'Track applications', description: 'Record your own submissions and next actions.', route: '/app/applications', state: 'connected' },
  { number: 16, title: 'Visa & departure', description: 'Use official destination resources for steps beyond the current workspace.', route: '/resources', state: 'guidance' },
];

function Section({ id, eyebrow, title, children, className = '' }: { id?: string; eyebrow: string; title: ReactNode; children: ReactNode; className?: string }) {
  return <section id={id} className={`atlas-public-section ${className}`}><div className="atlas-public-section-head"><span className="atlas-public-eyebrow">{eyebrow}</span><h2>{title}</h2></div>{children}</section>;
}

const pathwayChapters = [
  { number: '01', label: 'Discover your direction', range: '01—04', from: 1, to: 4 },
  { number: '02', label: 'Explore and compare', range: '05—08', from: 5, to: 8 },
  { number: '03', label: 'Build your plan', range: '09—12', from: 9, to: 12 },
  { number: '04', label: 'Apply and depart', range: '13—16', from: 13, to: 16 },
];

function AtlasPathway() {
  const [selected, setSelected] = useState(0); const current = stages[selected];
  return <div className="atlas-pathway"><div className="atlas-pathway-rail" role="tablist" aria-label="Sixteen-stage student journey">{pathwayChapters.map(chapter => <div className="atlas-pathway-chapter" key={chapter.number}><div className="atlas-pathway-chapter-head"><span>CHAPTER {chapter.number}</span><strong>{chapter.label}</strong><small>{chapter.range}</small></div>{stages.slice(chapter.from - 1, chapter.to).map((stage, offset) => { const index = chapter.from - 1 + offset; return <button type="button" role="tab" aria-selected={selected === index} className={selected === index ? 'is-selected' : ''} key={stage.number} onClick={() => setSelected(index)}><span>{String(stage.number).padStart(2, '0')}</span><strong>{stage.title}</strong><ChevronRight size={14}/></button>; })}</div>)}</div><article className="atlas-pathway-detail"><div className="atlas-pathway-index">{String(current.number).padStart(2, '0')} <span>/ 16 · {current.number === 1 ? 'DISCOVER' : current.number === 8 ? 'COMPARE' : current.number === 16 ? 'DEPART' : 'NEXT WAYPOINT'}</span></div><h3>{current.title}</h3><p>{current.description}</p><div className="atlas-pathway-status"><span className={current.state === 'connected' ? 'is-connected' : 'is-guidance'}>{current.state === 'connected' ? <Check size={13}/> : <Sparkles size={13}/>} {current.state === 'connected' ? 'Connected to the workspace' : 'Official guidance layer'}</span></div>{current.route ? <Link className="atlas-public-text-link" to={current.route}>Open this stage <ChevronRight size={14}/></Link> : <span className="atlas-public-muted">Open the official Resource Centre</span>}</article></div>;
}

function AtlasHeroJourney() {
  const [selected, setSelected] = useState(1);
  const anchors = [{ number: '01', label: 'DISCOVER', copy: 'Start with goals, destinations and context.' }, { number: '08', label: 'COMPARE', copy: 'See the trade-offs before you commit.' }, { number: '16', label: 'DEPART', copy: 'Move forward with official guidance.' }];
  const current = anchors[selected];
  return <div className="atlas-hero-path-visual atlas-hero-journey" aria-label="Interactive Atlas journey preview"><div className="atlas-hero-grid-lines" aria-hidden="true"/><div className="atlas-hero-path-line"/><div className="atlas-hero-route route-a"/><div className="atlas-hero-route route-b"/>{anchors.map((anchor, index) => <button type="button" key={anchor.number} className={`atlas-hero-node node-${index + 1} ${selected === index ? 'is-selected' : ''}`} onClick={() => setSelected(index)} title={`${anchor.number} ${anchor.label}`}><span>{anchor.number}</span><small>{anchor.label}</small></button>)}<div className="atlas-hero-note"><span>ATLAS / 01–16 · SAMPLE PREVIEW</span><strong>{current.copy}</strong><small>Next waypoint · {current.label}</small></div><div className="atlas-hero-product-preview"><div className="atlas-preview-topline"><span><Compass size={13}/> STUDENT COMMAND CENTRE</span><small>Illustrative UI</small></div><div className="atlas-preview-row"><div><small>STUDY DIRECTION</small><strong>Biology · Bachelor</strong></div><div><small>JOURNEY</small><strong>{current.number} / 16</strong></div></div><div className="atlas-preview-progress"><i style={{ width: `${selected === 0 ? 18 : selected === 1 ? 55 : 92}%` }}/></div><div className="atlas-preview-next"><span>NEXT USEFUL ACTION</span><b>{selected === 0 ? 'Build your profile' : selected === 1 ? 'Review a comparison' : 'Check official departure guidance'}</b></div></div></div>;
}

function AtlasProductModules() {
  return <div className="atlas-product-modules"><article className="atlas-product-module"><div className="atlas-product-module-head"><span>01 · FIND YOUR FIT</span><small>PREVIEW · SAMPLE UI</small></div><h3>Discover with context.</h3><p>Search by level, subject and destination while keeping missing evidence visible.</p><div className="atlas-product-preview"><div className="atlas-product-preview-label"><Search size={12}/> opportunity discovery</div><div className="atlas-preview-fields"><div className="atlas-preview-field"><span>Study level</span><strong>Bachelor</strong></div><div className="atlas-preview-field"><span>Subject</span><strong>Biology</strong></div><div className="atlas-preview-field"><span>Destination</span><strong>Choose a country</strong></div></div></div><Link className="atlas-module-link" to="/app/opportunities">Explore Opportunities <ChevronRight size={14}/></Link></article><article className="atlas-product-module"><div className="atlas-product-module-head"><span>02 · SEE THE TRADE-OFFS</span><small>PREVIEW · SAMPLE UI</small></div><h3>Compare what matters.</h3><p>Put tuition, duration, requirements, funding and evidence status side by side.</p><div className="atlas-product-preview"><div className="atlas-product-preview-label"><Scale size={12}/> compare lab</div><div className="atlas-preview-fields"><div className="atlas-preview-field"><span>Tuition</span><strong>Source-linked</strong></div><div className="atlas-preview-field"><span>Deadline</span><strong>Review current source</strong></div><div className="atlas-preview-field"><span>Evidence</span><strong>Visible by field</strong></div></div></div><Link className="atlas-module-link" to="/app/compare">Open Compare Lab <ChevronRight size={14}/></Link></article><article className="atlas-product-module"><div className="atlas-product-module-head"><span>03 · KNOW YOUR NEXT MOVE</span><small>PREVIEW · SAMPLE UI</small></div><h3>Turn research into action.</h3><p>Keep the next action, documents, deadlines and preparation signals in one place.</p><div className="atlas-product-preview"><div className="atlas-product-preview-label"><ListChecks size={12}/> planning pulse</div><div className="atlas-preview-next"><span>YOUR NEXT USEFUL ACTION</span><b>Update the student profile</b></div><div className="atlas-preview-progress"><i/></div><div className="atlas-preview-check"><Check size={13}/> Status stays account-scoped</div></div><Link className="atlas-module-link" to="/register">Build My Study Plan <ChevronRight size={14}/></Link></article></div>;
}

function AtlasEvidenceStory() {
  return <div className="atlas-evidence-story"><article className="atlas-evidence-step"><b>01 · SOURCE</b><h3>See where it came from.</h3><p>Official links, source organizations and check dates stay attached to the records you research.</p></article><article className="atlas-evidence-step"><b>02 · UNDERSTAND</b><h3>Know what is missing.</h3><p>Verified, review-needed and unknown fields are distinct. Unknown is a prompt to investigate, not a negative verdict.</p></article><article className="atlas-evidence-step"><b>03 · ACT</b><h3>Take a defensible next step.</h3><p>Use the relevant workflow, official resource or human-review boundary before relying on a result.</p></article></div>;
}

export function AtlasHomePage() {
  usePageMetadata('Your Potential. A Clearer Path.', 'Research international study opportunities with source context and plan your next steps in a private workspace.');
  const faqs = [
    { question: 'Does ProofPath guarantee admission or funding?', answer: 'No. ProofPath provides research and preparation tools. Admission, scholarships and visas are decided by the relevant institutions and authorities.' },
    { question: 'Where do university and scholarship records come from?', answer: 'Published records are sourced from the existing reviewed catalogue and retain source references. Missing or unpublished records are not replaced with invented examples.' },
    { question: 'How does eligibility matching work?', answer: 'Matching compares the profile context you provide with available, source-linked rules. It is a planning aid, not an admission decision or guarantee.' },
    { question: 'What happens when information is unknown?', answer: 'Unknown information stays visibly unknown, with a suggested source or next investigation step. It is never silently converted into a negative result.' },
    { question: 'Can students use the platform without uploading documents?', answer: 'Yes. Uploads are optional and account-scoped. Use only the storage and consent settings you understand.' },
    { question: 'How is student information protected?', answer: 'The existing authenticated workspace uses account-scoped APIs, session controls, CSRF protection and private document boundaries. Do not upload sensitive documents to an untrusted environment.' },
    { question: 'Which AI features are currently available?', answer: 'The workspace labels live-provider availability explicitly. Deterministic and grounded guidance can remain available when an external provider is unconfigured.' },
  ];
  const [faq, setFaq] = useState<number | null>(null);
  const resourceCategories = [{ label: 'Study destinations', icon: Globe2 }, { label: 'Admissions', icon: Compass }, { label: 'Scholarships', icon: WalletCards }, { label: 'Tests & credentials', icon: FileText }, { label: 'Visa & departure', icon: ListChecks }];
  return <div className="atlas-public"><AtlasPublicHeader/><main>
    <section className="atlas-public-hero"><div className="atlas-public-hero-copy"><span className="atlas-public-eyebrow">PROOFPATH ATLAS · GLOBAL EDUCATION INTELLIGENCE</span><h1>Your future abroad deserves a <em>better plan.</em></h1><p>Discover the right study opportunities, understand your options, prepare stronger applications and navigate every important step with one connected student workspace.</p><div className="atlas-hero-actions"><Link className="atlas-public-cta" to="/register">Build My Study Plan <ArrowUpRight size={16}/></Link><a className="atlas-public-secondary-link" href="#journey">Explore the Journey <ArrowDownRight size={16}/></a></div><div className="atlas-hero-trust"><ShieldCheck size={16}/><span>Source-linked research · student-owned planning · honest unknowns</span></div></div><AtlasHeroJourney/></section>
    <section id="journey" className="atlas-public-journey"><div className="atlas-public-section-head"><span className="atlas-public-eyebrow">THE STUDENT PATHFINDER</span><h2>Sixteen milestones.<br/><em>One direction forward.</em></h2><p>Turn a study-abroad ambition into a clear, evidence-aware action plan — from your first question to a prepared departure.</p></div><AtlasPathway/></section>
    <Section id="platform" eyebrow="FROM UNCERTAINTY TO A DECISION YOU CAN EXPLAIN" title={<>Make your next move <em>meaningful.</em></>}><AtlasProductModules/></Section>
    <Section id="discover" eyebrow="EVERY RESULT HAS AN EVIDENCE TRAIL" title={<>Research with context.<br/><em>Decide with confidence.</em></>}><div className="atlas-public-signal-grid"><div className="atlas-public-signal-card atlas-signal-dark"><span className="atlas-public-eyebrow">CATALOGUE BOUNDARY</span><strong>Records appear when reviewed.</strong><p>The public catalogue does not invent counts or opportunities. When nothing published matches, ProofPath helps you adjust your research or find an official source.</p><Link to="/resources">Find an official next step <ChevronRight size={14}/></Link></div><div className="atlas-public-signal-card"><span className="atlas-public-eyebrow">FIELD-LEVEL STATES</span><ul><li><Check size={15}/> Verified — source and field are available</li><li><span className="atlas-status-dot pending"/> Review needed — freshness or evidence gap</li><li><span className="atlas-status-dot unknown"/> Unknown — investigate through the source</li></ul><p>Missing evidence is a useful prompt, not a judgement about your potential.</p></div></div></Section>
    <Section id="resources" eyebrow="OFFICIAL RESOURCE CENTRE" title={<>Start with the <em>source that matters.</em></>}><div className="atlas-public-resource-callout"><div><span className="atlas-public-eyebrow">DESTINATIONS · ADMISSIONS · TESTS · VISA</span><h3>Useful official links, organized for students.</h3><p>Find government, university and examination-provider resources even when the published catalogue has no matching record.</p></div><Link className="atlas-public-cta" to="/resources">Open Resource Centre <ExternalLink size={15}/></Link></div><div className="atlas-resource-categories">{resourceCategories.map(({ label, icon: Icon }) => <Link className="atlas-resource-category" to="/resources" key={label}><Icon size={15}/>{label}</Link>)}</div></Section>
    <Section id="trust" eyebrow="PROOFPATH STANDARD" title={<>Research with context.<br/><em>Decide with confidence.</em></>}><AtlasEvidenceStory/></Section>
    <Section eyebrow="COMMON QUESTIONS" title={<>Good questions make <em>better plans.</em></>}><div className="atlas-public-faq">{faqs.map((item, index) => <div className={`atlas-faq-item ${faq === index ? 'is-open' : ''}`} key={item.question}><button type="button" aria-expanded={faq === index} onClick={() => setFaq(faq === index ? null : index)}><span>{item.question}</span><ChevronRight size={16}/></button>{faq === index && <p>{item.answer}</p>}</div>)}</div></Section>
    <section className="atlas-public-final-cta"><span className="atlas-public-eyebrow">YOUR NEXT CHAPTER</span><h2>Your next chapter starts<br/><em>with a clear plan.</em></h2><p>Start with your goals. Explore your options. Build your path one meaningful step at a time.</p><Link className="atlas-public-cta" to="/register">Create Your Workspace <ArrowUpRight size={16}/></Link></section>
  </main><AtlasPublicFooter/></div>;
}

export function AtlasPublicLayout({ children }: { children: ReactNode }) { return <div className="atlas-public"><AtlasPublicHeader/>{children}<AtlasPublicFooter/></div>; }
