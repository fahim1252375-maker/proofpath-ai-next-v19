import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, Building2, Check, ChevronRight, Compass, ExternalLink, FileText, Globe2, GraduationCap, ListChecks, Menu, Scale, Search, ShieldCheck, Sparkles, Users, WalletCards, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { usePageMetadata } from '../lib/seo';
import { pathfinderStageDefinitions } from '../lib/pathfinderStages';
import './atlas-public.css';
import './atlas-v37.css';
import './atlas-home-audience.css';
import { AudiencePathway } from './AudiencePathway';
import { AtlasGlobeFeature } from './AtlasGlobeFeature';
import { SignaturePathway } from './SignaturePathway';
import { AtlasCampusDiorama } from './AtlasCampusDiorama';
const OrbitalAtlas = lazy(() => import('./OrbitalAtlas'));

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
  const links = [['Product', '/product'], ['Pathways', '#audiences'], ['Students', '/for-students'], ['Agencies', '/for-consultants'], ['Universities', '/for-universities'], ['Pricing', '/pricing'], ['Catalogue', '/universities'], ['Trust', '/trust']];
  return <header className="atlas-public-header"><AtlasBrand/><nav className={`atlas-public-nav ${open ? 'is-open' : ''}`} aria-label="Public navigation">{links.map(([label, href]) => href.startsWith('#') ? location.pathname === '/' ? <a key={label} href={href} onClick={() => setOpen(false)}>{label}</a> : <Link key={label} to={`/${href}`} onClick={() => setOpen(false)}>{label}</Link> : <Link key={label} to={href} onClick={() => setOpen(false)}>{label}</Link>)}</nav><div className="atlas-public-actions"><Link className="atlas-public-signin" to="/login">Sign in</Link><Link className="atlas-public-cta atlas-public-cta-small" to="/register">Start your path <ArrowUpRight size={14}/></Link><button type="button" className="atlas-public-menu" aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? <X size={19}/> : <Menu size={19}/>}</button></div></header>;
}

export function AtlasPublicFooter() {
  return <footer className="atlas-public-footer"><div><AtlasBrand/><p>Research with context. Plan with care.</p></div><div className="atlas-footer-links"><div><small>EXPLORE</small><Link to="/product">Product</Link><Link to="/how-it-works">How it works</Link><Link to="/universities">Catalogue</Link><Link to="/scholarships">Scholarships</Link></div><div><small>PARTNERS</small><Link to="/for-universities">For universities</Link><Link to="/for-consultants">For consultants</Link><Link to="/pricing">Plans</Link><Link to="/book-demo">Book a demo</Link></div><div><small>TRUST & HELP</small><Link to="/trust">Trust and security</Link><Link to="/ai-architecture">AI architecture</Link><Link to="/faq">FAQ</Link><Link to="/docs">Product docs</Link></div></div><div className="atlas-footer-bottom"><span>© 2026 ProofPath AI · Atlas foundation</span><span>No admission or funding guarantees.</span></div></footer>;
}

function Section({ id, eyebrow, title, children, className = '' }: { id?: string; eyebrow: string; title: ReactNode; children: ReactNode; className?: string }) {
  return <section id={id} className={`atlas-public-section ${className}`}><div className="atlas-public-section-head"><span className="atlas-public-eyebrow">{eyebrow}</span><h2>{title}</h2></div>{children}</section>;
}

function AtlasHeroJourney() {
  const [selected, setSelected] = useState(1);
  const anchors = [{ number: '01', label: 'DISCOVER', copy: 'Clarify your direction before you shortlist.' }, { number: '08', label: 'COMPARE', copy: 'See the trade-offs before you decide.' }, { number: '16', label: 'DEPART', copy: 'Use official guidance for the next step.' }];
  const current = anchors[selected];
  return <div className="atlas-hero-path-visual atlas-hero-journey" aria-label={`Interactive illustration of the ${pathfinderStageDefinitions.length}-stage student pathway`}><div className="atlas-hero-grid-lines" aria-hidden="true"/><div className="atlas-hero-path-line"/><div className="atlas-hero-route route-a"/><div className="atlas-hero-route route-b"/>{anchors.map((anchor, index) => <button type="button" key={anchor.number} className={`atlas-hero-node node-${index + 1} ${selected === index ? 'is-selected' : ''}`} onClick={() => setSelected(index)} aria-pressed={selected === index}><span>{anchor.number}</span><small>{anchor.label}</small></button>)}<div className="atlas-hero-note" aria-live="polite"><span>PATHWAY PREVIEW · PERSONAL STATUS IS PRIVATE</span><strong>{current.copy}</strong><small>Waypoint {current.number} · {current.label}</small></div><div className="atlas-hero-product-preview"><div className="atlas-preview-topline"><span><Compass size={13}/> STUDENT PATHFINDER</span><small>Product preview</small></div><div className="atlas-preview-row"><div><small>PATHWAY</small><strong>{pathfinderStageDefinitions.length} stages</strong></div><div><small>YOUR STATUS</small><strong>Visible after sign-in</strong></div></div><div className="atlas-preview-next"><span>SELECTED WAYPOINT · {current.label}</span><b>{selected === 0 ? 'Set a direction you can research' : selected === 1 ? 'Compare published options' : 'Open official destination guidance'}</b></div></div></div>;
}

function AtlasAudiencePaths() {
  const audiences = [
    {
      number: '01', label: 'STUDENT', title: 'A plan that stays yours.',
      description: 'Explore published records, compare options, organise applications and keep private documents under your control.',
      details: ['Source-linked discovery', 'Personal tasks and applications', 'Private document workspace'],
      href: '/for-students', workspace: '/register', action: 'Explore the student path', icon: GraduationCap,
    },
    {
      number: '02', label: 'AGENCY & COUNSELLOR', title: 'A clearer team workflow.',
      description: 'Use the role-scoped agency workspace for a manual lead pipeline, counsellor assignments and consent-based planning summaries.',
      details: ['Workspace-scoped CRM and follow-ups', 'Counsellor workload views', 'Student details only with current consent'],
      href: '/for-consultants', workspace: '/app/workspaces', action: 'Explore agency workflows', icon: Users,
    },
    {
      number: '03', label: 'INSTITUTION', title: 'Operations with clear boundaries.',
      description: 'Manage private programme records, enquiries and internal admissions activity inside a role-scoped institution workspace.',
      details: ['Private programme lifecycle', 'Enquiry and internal admission records', 'No external application submission'],
      href: '/for-universities', workspace: '/app/workspaces', action: 'Explore institution workflows', icon: Building2,
    },
  ];

  return <section className="atlas-audience-section" id="audiences" aria-labelledby="atlas-audience-title">
    <div className="atlas-home-section-heading"><span className="atlas-public-eyebrow">ONE PLATFORM · DISTINCT WORKSPACES</span><h2 id="atlas-audience-title">A useful next step for <em>every role.</em></h2><p>Choose the experience that fits your work. Agency and institution tools require the right workspace role and membership; student information stays private unless the student chooses to share it.</p></div>
    <div className="atlas-audience-grid">{audiences.map(({ number, label, title, description, details, href, workspace, action, icon: Icon }) => <article className="atlas-audience-card" key={label}>
      <div className="atlas-audience-card-top"><span>{number} / {label}</span><Icon size={19} aria-hidden="true"/></div>
      <h3>{title}</h3><p>{description}</p>
      <ul>{details.map(detail => <li key={detail}><Check size={13}/>{detail}</li>)}</ul>
      <div className="atlas-audience-card-actions"><Link to={href}>{action}<ChevronRight size={14}/></Link><Link className="atlas-audience-workspace-link" to={workspace}>{workspace === '/register' ? 'Create account' : 'Open workspaces'}<ArrowUpRight size={13}/></Link></div>
    </article>)}</div>
    <p className="atlas-audience-availability"><ShieldCheck size={14}/> Workspace features are present in the application; availability depends on deployment configuration, account role and membership. Paid plans, external integrations and partner status are not implied.</p>
  </section>;
}

function AtlasGlobalIllustration() {
  return <section className="atlas-home-global" aria-labelledby="atlas-home-global-title">
    <div className="atlas-home-globe-frame"><Suspense fallback={<div className="atlas-home-globe-loading" role="status">Preparing the conceptual globe…</div>}><OrbitalAtlas/></Suspense><span className="atlas-home-globe-label">CONCEPTUAL ATLAS · NO LIVE INSTITUTION PINS</span></div>
    <div className="atlas-home-global-copy"><span className="atlas-public-eyebrow">GLOBAL DISCOVERY · EVIDENCE FIRST</span><h2 id="atlas-home-global-title">See a wider world.<br/><em>Check every detail.</em></h2><p>The three-dimensional globe is an illustration, not a map of verified universities. Catalogue listings come from the published records available in the current environment, and may be empty.</p><div className="atlas-home-global-actions"><Link className="atlas-public-cta" to="/universities">Browse universities <ArrowUpRight size={14}/></Link><Link className="atlas-public-secondary-link" to="/scholarships">Explore scholarships <ChevronRight size={14}/></Link></div><small><ShieldCheck size={13}/> A globe position is never a verification signal.</small></div>
  </section>;
}

function AtlasProductModules() {
  return <div className="atlas-product-modules"><article className="atlas-product-module"><div className="atlas-product-module-head"><span>01 · FIND YOUR FIT</span><small>WORKFLOW PREVIEW</small></div><h3>Discover with context.</h3><p>Search by level, subject and destination while keeping missing evidence visible.</p><div className="atlas-product-preview"><div className="atlas-product-preview-label"><Search size={12}/> published catalogue search</div><div className="atlas-preview-fields"><div className="atlas-preview-field"><span>Study level</span><strong>Use a catalogue filter</strong></div><div className="atlas-preview-field"><span>Subject</span><strong>Search published records</strong></div><div className="atlas-preview-field"><span>Destination</span><strong>Filter by country</strong></div></div></div><Link className="atlas-module-link" to="/programs">Explore published programmes <ChevronRight size={14}/></Link></article><article className="atlas-product-module"><div className="atlas-product-module-head"><span>02 · SEE THE TRADE-OFFS</span><small>CONNECTED WORKFLOW</small></div><h3>Compare what matters.</h3><p>Compare fields that exist in the published records. Missing tuition, deadlines and requirements stay marked as not listed.</p><div className="atlas-product-preview"><div className="atlas-product-preview-label"><Scale size={12}/> compare lab</div><div className="atlas-preview-fields"><div className="atlas-preview-field"><span>Tuition</span><strong>Shown when supported</strong></div><div className="atlas-preview-field"><span>Requirements</span><strong>Source-linked where present</strong></div><div className="atlas-preview-field"><span>Evidence</span><strong>Visible on record details</strong></div></div></div><Link className="atlas-module-link" to="/app/compare">Open Compare Lab <ChevronRight size={14}/></Link></article><article className="atlas-product-module"><div className="atlas-product-module-head"><span>03 · KNOW YOUR NEXT MOVE</span><small>ACCOUNT-SCOPED</small></div><h3>Turn research into action.</h3><p>Use your own profile, applications, documents, tasks and deadlines inside the private workspace.</p><div className="atlas-product-preview"><div className="atlas-product-preview-label"><ListChecks size={12}/> personal planning</div><div className="atlas-preview-next"><span>YOUR NEXT USEFUL ACTION</span><b>Shown inside your private account</b></div><div className="atlas-preview-check"><Check size={13}/> Public previews do not load personal status</div></div><Link className="atlas-module-link" to="/app/pathfinder">Open Student Pathfinder <ChevronRight size={14}/></Link></article></div>;
}

export function AtlasHomePage() {
  usePageMetadata('Your global education journey, guided by evidence.', 'Explore published study opportunities, understand your options and build a clearer pathway with source context.');
  const location = useLocation();
  useEffect(() => {
    if (location.pathname !== '/' || location.hash !== '#audiences') return;
    const target = document.getElementById('audiences');
    if (!target) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.requestAnimationFrame(() => target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' }));
  }, [location.pathname, location.hash]);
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
  return <div className="atlas-public atlas-v37-home"><AtlasPublicHeader/><main>
    <section className="atlas-public-hero"><div className="atlas-public-hero-copy"><span className="atlas-public-eyebrow">PROOFPATH ATLAS · GLOBAL EDUCATION INTELLIGENCE</span><h1>Your global education journey, <em>guided by evidence.</em></h1><p>Explore opportunities, understand your options, and build a clearer pathway from your first question to your next academic step.</p><div className="atlas-hero-actions"><a className="atlas-public-cta" href="#discover">Explore ProofPath <ArrowUpRight size={16}/></a><a className="atlas-public-secondary-link" href="#journey">Discover Your Pathway <ArrowDownRight size={16}/></a></div><div className="atlas-hero-trust"><ShieldCheck size={16}/><span>Published records · source context · honest unknowns</span></div></div><AtlasHeroJourney/></section>
    <AudiencePathway/>
    <SignaturePathway/>
    <Section id="platform" eyebrow="FROM UNCERTAINTY TO A DECISION YOU CAN EXPLAIN" title={<>Make your next move <em>meaningful.</em></>}><AtlasProductModules/></Section>
    <Section id="discover" eyebrow="PUBLISHED CATALOGUE · SOURCE CONTEXT" title={<>Research with context.<br/><em>Decide with confidence.</em></>}><div className="atlas-public-discovery"><form className="atlas-v37-search" action="/programs" method="get"><div className="atlas-v37-search-heading"><div><span className="atlas-public-eyebrow">DISCOVER & COMPARE</span><h3>Search published programmes.</h3></div><GraduationCap size={22} aria-hidden="true"/></div><div className="atlas-v37-search-fields"><label><span>Programme, subject or university</span><input type="search" name="q" placeholder="Search the published catalogue"/></label><label><span>Country code</span><input name="country" inputMode="text" maxLength={2} pattern="[A-Za-z]{2}" placeholder="e.g. GB"/></label><label><span>Degree</span><select name="degree" defaultValue=""><option value="">Any listed degree</option><option value="Bachelor">Bachelor</option><option value="Master">Master</option><option value="Doctorate">Doctorate</option><option value="Associate">Associate</option><option value="Certificate">Certificate</option></select></label><label><span>Subject</span><input name="subject" placeholder="Any listed subject"/></label><button type="submit" className="atlas-public-cta"><Search size={15} aria-hidden="true"/> Search programmes</button></div><p>Results come from published catalogue records. Unpublished candidates are not shown.</p></form><div className="atlas-public-signal-grid"><div className="atlas-public-signal-card atlas-signal-dark"><span className="atlas-public-eyebrow">CATALOGUE BOUNDARY</span><strong>Records appear when reviewed.</strong><p>When no published record matches, adjust the search or check an official source. Missing data stays unknown.</p><Link to="/resources">Find an official next step <ChevronRight size={14}/></Link></div><div className="atlas-public-signal-card"><span className="atlas-public-eyebrow">FIELD-LEVEL STATES</span><ul><li><Check size={15}/> Verified — source and field are available</li><li><span className="atlas-status-dot pending"/> Review needed — freshness or evidence gap</li><li><span className="atlas-status-dot unknown"/> Unknown — investigate through the source</li></ul><p>Tuition and requirements should be confirmed with the linked official source.</p></div></div><div className="atlas-v37-catalogue-links"><Link to="/universities">Explore universities <ChevronRight size={14}/></Link><Link to="/programs">Browse programmes <ChevronRight size={14}/></Link><Link to="/scholarships">Explore scholarships <ChevronRight size={14}/></Link></div></div></Section>
    <Section id="eligibility" eyebrow="ELIGIBILITY & AFFORDABILITY · EXPLAINABLE SIGNALS" title={<>Understand the fit.<br/><em>Keep the unknowns visible.</em></>}><div className="atlas-v37-eligibility"><div className="atlas-v37-eligibility-copy"><span className="atlas-public-eyebrow">PROFILE-BASED MATCHING</span><h3>Evidence informs a next step, not an outcome guarantee.</h3><p>The current matcher returns four statuses from available profile and published requirement data. It does not calculate admission probability. If a requirement or currency cannot be compared safely, the result remains unknown.</p><Link className="atlas-public-cta" to="/app/pathfinder/matcher">Review eligibility in Pathfinder <ArrowUpRight size={14}/></Link></div><ul className="atlas-v37-status-list"><li><span className="status-eligible"/> <span><b>Eligible</b><small>No mismatch or unknown was detected in the compared fields.</small></span></li><li><span className="status-conditional"/> <span><b>Conditionally eligible</b><small>Some fit signals exist, while one or more required details remain unresolved.</small></span></li><li><span className="status-ineligible"/> <span><b>Not eligible</b><small>A known mismatch was found against the current comparison.</small></span></li><li><span className="status-unknown"/> <span><b>Unknown</b><small>Evidence is missing or cannot be compared safely.</small></span></li></ul><div className="atlas-v37-budget-note"><WalletCards size={18} aria-hidden="true"/><div><b>Build an affordability estimate from your own assumptions.</b><p>Use the budget planner to organize costs. Catalogue tuition appears only when supported by an officially verified field; living costs and other assumptions are user-entered.</p></div><Link to="/app/budget" aria-label="Open budget planner"><ArrowUpRight size={16}/></Link></div><p className="atlas-v37-status-caveat">“Additional qualification required” is not a separate current matcher status; review the cited requirement and next action before interpreting a result.</p></div></Section>
    <AtlasGlobeFeature/>
    <AtlasCampusDiorama/>
    <Section id="research" eyebrow="RESEARCH INTELLIGENCE · NO SIMULATED RESULTS" title={<>Ask a better question.<br/><em>Inspect every source.</em></>}><div className="atlas-v37-research"><div><span className="atlas-public-eyebrow">WORKSPACE RESEARCH</span><h3>Keep the question, finding and citation connected.</h3><p>Use the authenticated research and intelligence workspaces to review available catalogue information, source references and saved work. This public page does not run a research request or invent findings.</p><Link className="atlas-public-cta" to="/app/research">Open Research Library <ArrowUpRight size={14}/></Link></div><ol><li><span>01</span><div><b>Choose a question</b><small>Start with a specific university, programme or requirement.</small></div></li><li><span>02</span><div><b>Review the available record</b><small>Research is bounded by data and sources currently connected to ProofPath.</small></div></li><li><span>03</span><div><b>Open the citation</b><small>Confirm current details with the official publisher before acting.</small></div></li></ol></div></Section>
    <Section id="resources" eyebrow="OFFICIAL RESOURCE CENTRE" title={<>Start with the <em>source that matters.</em></>}><div className="atlas-public-resource-callout"><div><span className="atlas-public-eyebrow">DESTINATIONS · ADMISSIONS · TESTS · VISA</span><h3>Useful official links, organized for students.</h3><p>Find government, university and examination-provider resources even when the published catalogue has no matching record.</p></div><Link className="atlas-public-cta" to="/resources">Open Resource Centre <ExternalLink size={15}/></Link></div><div className="atlas-resource-categories">{resourceCategories.map(({ label, icon: Icon }) => <Link className="atlas-resource-category" to="/resources" key={label}><Icon size={15}/>{label}</Link>)}</div></Section>
    <Section id="trust" eyebrow="EVIDENCE PASSPORT · FIELD-LEVEL PROVENANCE" title={<>Every important decision<br/><em>should have a source.</em></>}><div className="atlas-v37-passport"><div className="atlas-v37-passport-intro"><p>Published programme detail pages expose source records and available field evidence. What is not recorded remains labelled as not listed or unknown.</p><Link to="/programs">Open published programme records <ArrowUpRight size={14}/></Link></div><article><span>01 · SOURCE</span><h3>Official publisher</h3><p>Source title, publisher, URL and freshness details where the record includes them.</p><ExternalLink size={16} aria-hidden="true"/></article><article><span>02 · FIELD EVIDENCE</span><h3>Requirement relationship</h3><p>Admission requirement values connect to their source reference and verification status.</p><ShieldCheck size={16} aria-hidden="true"/></article><article><span>03 · REVIEW TRACE</span><h3>Check and snapshot dates</h3><p>Record detail can show the latest source check, review outcome and available snapshot hash.</p><FileText size={16} aria-hidden="true"/></article></div></Section>
    <Section id="plans" eyebrow="PERSONALISED WORKSPACES · DISTINCT ACCESS" title={<>Different teams.<br/><em>One connected foundation.</em></>}><div className="atlas-v37-workspaces"><article><span>STUDENT WORKSPACE</span><h3>Plan your next move.</h3><p>Pathfinder milestones, published catalogue discovery, comparisons, applications, documents, budget and deadlines are available in the signed-in student workspace.</p><Link to="/app/pathfinder">Open Student Pathfinder <ArrowUpRight size={14}/></Link></article><article><span>AGENCY WORKSPACE</span><h3>Coordinate with consent.</h3><p>Workspace membership, invitations, counsellor assignments and consent-scoped planning summaries are supported. A lead CRM and follow-up pipeline are not connected here.</p><Link to="/app/workspaces">Open Agency Workspace <ArrowUpRight size={14}/></Link></article><article><span>INSTITUTION WORKSPACE</span><h3>Start with your team.</h3><p>Institution staff membership and activity use the generic workspace foundation. Programme management, enquiries and admissions are unavailable in this build.</p><Link to="/app/workspaces">Open Institution Workspace <ArrowUpRight size={14}/></Link></article></div></Section>
    <Section eyebrow="COMMON QUESTIONS" title={<>Good questions make <em>better plans.</em></>}><div className="atlas-public-faq">{faqs.map((item, index) => <div className={`atlas-faq-item ${faq === index ? 'is-open' : ''}`} key={item.question}><button type="button" aria-expanded={faq === index} onClick={() => setFaq(faq === index ? null : index)}><span>{item.question}</span><ChevronRight size={16}/></button>{faq === index && <p>{item.answer}</p>}</div>)}</div></Section>
    <AtlasGlobalIllustration/>
    <AtlasAudiencePaths/>
    <section className="atlas-public-final-cta"><span className="atlas-public-eyebrow">YOUR NEXT CHAPTER</span><h2>Your next chapter starts<br/><em>with a clear plan.</em></h2><p>Start with your goals. Explore your options. Build your path one meaningful step at a time.</p><Link className="atlas-public-cta" to="/register">Create Your Workspace <ArrowUpRight size={16}/></Link></section>
  </main><AtlasPublicFooter/></div>;
}

export function AtlasPublicLayout({ children }: { children: ReactNode }) { return <div className="atlas-public"><AtlasPublicHeader/>{children}<AtlasPublicFooter/></div>; }
