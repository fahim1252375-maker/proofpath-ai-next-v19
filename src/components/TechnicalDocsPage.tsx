import { Link } from 'react-router-dom';
import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Bot,
  CheckCircle2,
  CircleDashed,
  Clock3,
  Database,
  FileCheck2,
  GraduationCap,
  Globe2,
  Network,
  Settings2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import './technical-docs.css';
import { api } from '../lib/api';

type DocsSection = 'overview' | 'ai' | 'mcp';

const toolNames = [
  'search_universities',
  'get_university_details',
  'search_programmes',
  'compare_programmes',
  'search_scholarships',
];

function StatusCard({
  status,
  icon: Icon,
  title,
  children,
}: {
  status: string;
  icon: typeof CheckCircle2;
  title: string;
  children: ReactNode;
}) {
  return (
    <article className="card technical-docs-status-card">
      <span className="technical-docs-status"><Icon size={14} aria-hidden="true" />{status}</span>
      <h3>{title}</h3>
      <p>{children}</p>
    </article>
  );
}

function SourceListedStatusCard() {
  const [result, setResult] = useState<{ state: 'loading' | 'live' | 'not_published' | 'unavailable'; counts?: { universities: number; programmes: number; scholarships: number; total: number } }>({ state: 'loading' });
  useEffect(() => {
    let active = true;
    void api<{ release: { counts: { universities: number; programmes: number; scholarships: number; total: number } } | null }>('/source-listed-discovery?page=1&pageSize=1')
      .then((data) => { if (active) setResult(data.release ? { state: 'live', counts: data.release.counts } : { state: 'not_published' }); })
      .catch(() => { if (active) setResult({ state: 'unavailable' }); });
    return () => { active = false; };
  }, []);
  if (result.state === 'live' && result.counts) return <StatusCard status="PUBLISHED ON STAGING · SOURCE-LISTED" icon={CheckCircle2} title="Source-Listed Discovery">{result.counts.universities} universities, {result.counts.programmes} programmes and {result.counts.scholarships} scholarships/awards ({result.counts.total} total). All are explicitly not independently verified and remain separate from the empty Verified Catalogue and Copilot evidence.</StatusCard>;
  if (result.state === 'not_published') return <StatusCard status="APPROVED PACKAGE · NOT PUBLIC" icon={CircleDashed} title="Source-Listed Discovery">The approved package contains 68 universities, 157 programmes and 48 scholarships/awards (273 total). Staging shows zero public source-listed records until an Administrator imports and publishes the exact release.</StatusCard>;
  if (result.state === 'unavailable') return <StatusCard status="STATUS UNAVAILABLE" icon={CircleDashed} title="Source-Listed Discovery">The public source-listed count could not be loaded. See the live discovery page for the current release state; source-listed records are never independently verified by this dataset.</StatusCard>;
  return <StatusCard status="CHECKING LIVE API" icon={CircleDashed} title="Source-Listed Discovery">Checking the public release API for the current source-listed counts and publication state.</StatusCard>;
}

export function TechnicalDocsPage({ section = 'overview' }: { section?: DocsSection }) {
  const ai = section === 'ai';
  const mcp = section === 'mcp';

  return (
    <main className="page-content technical-docs-page">
      <header className="technical-docs-hero">
        <div>
          <span className="prompt-kicker">PROOFPATH AI / PRODUCT & ENGINEERING</span>
          <h1>{ai ? 'AI architecture' : mcp ? 'MCP tool inventory' : 'Product and engineering brief'}</h1>
          <p>
            {ai
              ? 'How ProofPath retrieves, grounds and protects student-facing AI requests.'
              : mcp
                ? 'The available catalogue tools, their data boundary and the transports implemented in this source.'
                : 'A source-linked planning workspace for international study. This page separates implemented code, local tests, staging observations and configuration still required.'}
          </p>
        </div>
        <a className="technical-docs-health-link" href="/api/health/readiness">Live readiness JSON <ArrowUpRight size={14} aria-hidden="true" /></a>
      </header>

      <nav className="technical-docs-nav" aria-label="Product documentation">
        <Link to="/docs">Overview</Link>
        <Link to="/docs/data">Data lifecycle</Link>
        <Link to="/docs/ai">AI architecture</Link>
        <Link to="/docs/mcp">MCP inventory</Link>
        <Link to="/docs/prompts">Prompt library</Link>
      </nav>

      {ai ? (
        <>
          <section className="technical-docs-intro card">
            <div className="section-kicker"><Bot size={14} aria-hidden="true" /> AI request path</div>
            <p>Student request → authenticated ProofPath API → published-record retrieval → server-side provider adapter → response validation → cited answer. Catalogue facts are retrieved from published records; a model response never creates verification or eligibility.</p>
          </section>
          <section className="technical-docs-grid" aria-label="AI architecture and limits">
            <article className="card"><h2>Providers</h2><p>Local development supports Ollama on fixed loopback <code>127.0.0.1:11434</code>. The preferred local model is <code>qwen3.5:4b</code>, with <code>qwen3:4b</code> as a missing-model fallback. OpenAI Responses and Cloudflare Workers AI adapters are server-side options. Render staging readiness currently reports provider <code>none</code>; local Ollama is not reachable from Render.</p></article>
            <article className="card"><h2>Retrieval and grounding</h2><p>PostgreSQL lexical/full-text retrieval is used over published catalogue rows and their available official source references. No vector database, embedding index or hybrid-recall claim is made. If matching evidence is absent, the answer should say so instead of inventing a fact.</p></article>
            <article className="card"><h2>Cost and reliability controls</h2><p>Requests use bounded retrieval context, configured generation limits, request timeouts, a capped retry count, server-side usage logging and per-user rate limiting. Ollama generation is capped at 512 tokens even when the general configured limit is higher. The provider’s actual model name is recorded when available.</p></article>
            <article className="card"><h2>Privacy boundary</h2><p>Authentication and account-scoped context are enforced by the API. Student profile details are restricted to permitted local-provider requests; hosted provider requests do not receive private student profile context. Unpublished reviewer records and private documents are excluded from student retrieval.</p></article>
            <article className="card"><h2>Validation</h2><p>Structured output is validated by the application where requested. High-risk numeric claims are checked against evidence for the retrieved record. Unsupported fees, deadlines, scholarship terms, admission odds and visa outcomes must be withheld.</p></article>
            <article className="card"><h2>Observed runtime</h2><p>Local qwen3.5 inference and the qwen3 fallback were exercised on the developer machine. Staging readiness on the pre-release baseline reports AI unconfigured and live invocation disabled. See the dated release report for exact tests and observed timings.</p></article>
          </section>
          <section className="technical-docs-whitepaper card"><div className="section-kicker">LOCAL SETUP</div><p>Install the selected model yourself, keep Ollama bound to loopback, then set <code>AI_PROVIDER=ollama</code>, <code>AI_MODEL=qwen3.5:4b</code> and optionally <code>AI_FALLBACK_MODEL=qwen3:4b</code> in the server environment. The application does not download models and never configures a public Ollama endpoint.</p><Link to="/docs">Read the release and setup overview <ArrowUpRight size={14} aria-hidden="true" /></Link></section>
        </>
      ) : mcp ? (
        <>
          <section className="technical-docs-intro card"><div className="section-kicker"><Network size={14} aria-hidden="true" /> Published catalogue boundary</div><p>These tools query only published catalogue records. Programme results require a published parent university. Tool output may include source references and retrieval timestamps; unpublished candidate research and reviewer details are not returned.</p></section>
          <section className="technical-docs-grid" aria-label="MCP catalogue tools">
            {toolNames.map((name, index) => <article className="card technical-docs-tool" key={name}><span className="technical-docs-tool-index">0{index + 1}</span><h2><code>{name}</code></h2><p>{[
              'Search published universities by supported query and filters.',
              'Read a published university and its correctly related published programmes.',
              'Search published programmes by university, destination, degree or subject.',
              'Compare two to four published programmes without currency conversion or an inferred winner.',
              'Search published scholarships and return recorded deadline/source state without implying an open cycle.',
            ][index]}</p></article>)}
          </section>
          <section className="technical-docs-columns">
            <article className="card"><h2>Transports</h2><p>The custom local server uses MCP JSON-RPC over stdio. The application also mounts an authenticated HTTP MCP-compatible catalogue router. A public remote MCP server is not configured or claimed.</p><code>npm run mcp:stdio</code></article>
            <article className="card"><h2>Safety limits</h2><p>Tool names and arguments are allow-listed and schema-validated. No tool writes database rows. Student-facing API authorization and published-record filters remain in force; an empty public catalogue produces empty results.</p></article>
          </section>
        </>
      ) : (
        <>
          <section className="technical-docs-intro card">
            <div className="section-kicker"><GraduationCap size={14} aria-hidden="true" /> Executive product summary</div>
            <p>ProofPath AI is an international student platform under development. It is intended to help students organize study options, evidence, applications and preparation in one account-scoped workspace. It does not make admission, scholarship or visa decisions, and it does not guarantee outcomes.</p>
          </section>

          <section className="technical-docs-grid" aria-label="Problem, audience and product">
            <article className="card"><h2>The problem</h2><p>Study-abroad planning spreads information across university pages, programme rules, funding opportunities, application portals, documents and deadlines. Students need a clearer way to organize these independent tasks and keep source context visible.</p></article>
            <article className="card"><h2>Who it serves</h2><p>Students are the primary users. Agency counsellors and institution teams have separate workspace foundations. Administrators manage evidence review and catalogue publication controls.</p></article>
            <article className="card"><h2>The product</h2><p>Student profiles, personal opportunities, study pathways, comparison, applications, tasks and private documents connect to a planning dashboard. Public catalogue facts remain behind evidence and human-review gates.</p></article>
          </section>

          <section className="technical-docs-whitepaper card">
            <div className="section-kicker"><Users size={14} aria-hidden="true" /> Student journey</div>
            <ol className="technical-docs-journey">
              {['Create an account and complete a profile', 'Save personal or published opportunities', 'Build a study pathway and compare options', 'Track applications, documents and deadlines', 'Organize follow-ups and review actual progress'].map((step, index) => <li key={step}><span>{String(index + 1).padStart(2, '0')}</span>{step}</li>)}
            </ol>
            <p>This is a planning workflow. It does not assert that a student meets an institution’s requirements.</p>
          </section>

          <section className="technical-docs-whitepaper card">
            <div className="section-kicker"><FileCheck2 size={14} aria-hidden="true" /> Release status</div>
            <div className="technical-docs-status-grid">
              <StatusCard status="IMPLEMENTED" icon={CheckCircle2} title="Product modules">Student profiles, pathways, personal opportunities, applications, tasks, private document flows, agency/institution workspaces, CRM and administrator review controls are present in the source. Billing is not live.</StatusCard>
              <StatusCard status="LOCALLY TESTED" icon={CheckCircle2} title="Engineering checks">On 2026-12-18, 95 server test files passed and 1 was skipped; 358 tests passed and 2 were skipped. The focused Source-Listed Discovery integration test passed all 3 tests. Client and server TypeScript checks, production build and Gitleaks secret scan passed; server tests used disposable local PostgreSQL. The build reports a 543.62 kB lazy Atlas scene chunk advisory.</StatusCard>
              <StatusCard status="STAGING VERIFIED" icon={CheckCircle2} title="Verified Catalogue status">Staging health and readiness return HTTP 200. The Verified Catalogue university, programme and scholarship APIs each return zero records; Source-Listed Discovery counts appear in the separate live card.</StatusCard>
              <SourceListedStatusCard />
              <StatusCard status="STUDENT DISCOVERY" icon={Globe2} title="Browse available listings">Universities, Academic Programmes, Scholarships and Opportunities include separate Source-Listed Discovery sections. Search and supported filters use the live public discovery API; details link to the captured source and clearly state that listings are not independently verified. <Link to="/app/source-listed-discovery">Open Source-Listed Discovery <ArrowUpRight size={13} aria-hidden="true" /></Link></StatusCard>
              <StatusCard status="REQUIRES CONFIGURATION" icon={Settings2} title="External services">Staging readiness reports hosted AI unconfigured. Its email adapter reports Resend configured, but delivery was not tested here. Checkout is disabled; no paid plans or payment outcomes are claimed.</StatusCard>
              <StatusCard status="PLANNED" icon={CircleDashed} title="Future work">Catalogue expansion, new integrations and commercial offerings require evidence, human review, provider configuration and owner-approved terms. Research candidates are not public catalogue records.</StatusCard>
            </div>
          </section>

          <section className="technical-docs-grid" aria-label="Architecture and business model">
            <article className="card"><h2><Database size={16} aria-hidden="true" /> Application architecture</h2><p>React 19, TypeScript, React Router and Vite serve the client. Express 5 provides session-authenticated JSON and streaming endpoints. PostgreSQL 17 persists account-scoped product data and source evidence. SQL migrations are ordered from 0001 through 0076 in this release branch.</p></article>
            <article className="card"><h2><Bot size={16} aria-hidden="true" /> AI and retrieval</h2><p>Provider adapters remain server-side. Retrieval uses PostgreSQL lexical search over published records; there is no configured vector store. Grounding and citations are application-controlled. Local Ollama is for a developer machine, not Render.</p><Link to="/docs/ai">Read AI architecture <ArrowUpRight size={14} aria-hidden="true" /></Link></article>
            <article className="card"><h2><Network size={16} aria-hidden="true" /> MCP inventory</h2><p>Five read-only tools support published catalogue search, detail, and programme comparison. Local stdio and authenticated application transport are implemented; a remote public MCP deployment is not claimed.</p><Link to="/docs/mcp">Inspect the five tools <ArrowUpRight size={14} aria-hidden="true" /></Link></article>
            <article className="card"><h2>Privacy and guardrails</h2><p>Session authentication, CSRF protection, role checks, account ownership, organization membership and publication gates protect private workflows. Source-listed Discovery is separate from Verified Catalogue records and is excluded from Copilot evidence. AI output is not an approval. Student-entered opportunities are labelled unverified and stay private.</p><Link to="/docs/data">Read data lifecycle details <ArrowUpRight size={14} aria-hidden="true" /></Link></article>
            <article className="card"><h2>Commercial model</h2><p>The staging API exposes an available Free Student plan and proposed Premium Student, Agency/Counsellor and Institution plans. Prices are unset and checkout reports disabled. These are product foundations, not paying customers or revenue.</p></article>
            <article className="card"><h2>Business and roadmap</h2><p>Potential value is reduced fragmentation for students and clearer collaboration for counsellors and institutions. Future paid offerings depend on approved commercial terms, operational controls and a configured sandbox payment provider.</p></article>
          </section>

          <section className="technical-docs-whitepaper card">
            <div className="section-kicker"><Clock3 size={14} aria-hidden="true" /> Current service checks</div>
            <div className="technical-docs-live-links"><a href="/api/health">Health endpoint <ArrowUpRight size={13} aria-hidden="true" /></a><a href="/api/health/readiness">Readiness endpoint <ArrowUpRight size={13} aria-hidden="true" /></a><a href="https://github.com/fahim1252375-maker/proofpath-ai-next-v19" target="_blank" rel="noreferrer">GitHub repository <ArrowUpRight size={13} aria-hidden="true" /></a></div>
            <p>Staging readiness currently reports the database connected and hosted AI unconfigured. The Verified Catalogue APIs each return zero records; Source-Listed Discovery is published separately and shows its live counts above. This page reads public discovery counts from the staging API.</p>
          </section>
        </>
      )}
    </main>
  );
}
