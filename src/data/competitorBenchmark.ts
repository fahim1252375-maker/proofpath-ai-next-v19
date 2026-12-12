export type BenchmarkSource = {
  id: string;
  publisher: string;
  title: string;
  url: string;
  accessed: string;
  type: 'Official product page' | 'Official support documentation' | 'Official organization page';
  supports: string;
  limitation: string;
};

export type CompetitorProfile = {
  name: string;
  segments: Array<'student' | 'agency' | 'institution' | 'infrastructure'>;
  focus: string;
  capabilities: string[];
  evidence: string[];
  response: string;
};

export const BENCHMARK_AS_OF = '2026-12-12';

export const benchmarkSources: BenchmarkSource[] = [
  { id: 'studyportals-about', publisher: 'Studyportals', title: 'About Studyportals', url: 'https://studyportals.com/about-us/', accessed: BENCHMARK_AS_OF, type: 'Official organization page', supports: 'Studyportals describes its global study-choice platform and publishes reach figures for visitors, programmes and institutions.', limitation: 'Reach figures are vendor-reported and are not independently audited here.' },
  { id: 'studyportals-insights', publisher: 'Studyportals', title: 'Data and insights for institutions', url: 'https://studyportals.com/for-institutions/data-and-insights/', accessed: BENCHMARK_AS_OF, type: 'Official product page', supports: 'Institution-facing market and portfolio analytics positioning.', limitation: 'This page establishes the offer, not comparative accuracy or customer outcomes.' },
  { id: 'applyboard-partners', publisher: 'ApplyBoard Assist', title: 'How ApplyBoard works for recruitment partners', url: 'https://assist.applyboard.com/hc/en-us/articles/29074610147853-How-ApplyBoard-Works-for-Recruitment-Partners', accessed: BENCHMARK_AS_OF, type: 'Official support documentation', supports: 'Partner-facing search, eligibility filters, applications, tracking, document support and adjacent services.', limitation: 'Feature and institution-count descriptions are supplied by ApplyBoard.' },
  { id: 'idp-bangladesh', publisher: 'IDP Bangladesh', title: 'Study abroad counselling', url: 'https://www.idp.com/bangladesh/about-idp/study-abroad-counselling/', accessed: BENCHMARK_AS_OF, type: 'Official product page', supports: 'Bangladesh-facing counselling and study-abroad support positioning.', limitation: 'The page is a service description, not an independent service-quality assessment.' },
  { id: 'yocket-premium', publisher: 'Yocket', title: 'Yocket Premium', url: 'https://yocket.com/premium', accessed: BENCHMARK_AS_OF, type: 'Official product page', supports: 'Paid student guidance and application-support positioning.', limitation: 'Plan inclusions and prices may vary by market and date; no price comparison is made here.' },
  { id: 'studybeyond-tracking', publisher: 'Study Beyond', title: 'Application tracking', url: 'https://studyabroad-beyond.com/application-tracking/', accessed: BENCHMARK_AS_OF, type: 'Official product page', supports: 'Application tracking and partner workflow positioning.', limitation: 'Capabilities are described by the vendor and are not independently tested.' },
  { id: 'leverage-home', publisher: 'Leverage Edu', title: 'Study abroad services', url: 'https://leverageedu.com/', accessed: BENCHMARK_AS_OF, type: 'Official product page', supports: 'Admissions support and adjacent finance, housing, visa and career services described by the vendor.', limitation: 'Service availability varies; this page does not establish partner status or outcomes.' },
  { id: 'cialfo-saige', publisher: 'Cialfo Help Center', title: 'Using Saige, the AI assistant', url: 'https://help.cialfo.co/en/articles/11634915-using-saige-your-ai-assistant-for-smarter-faster-support', accessed: BENCHMARK_AS_OF, type: 'Official support documentation', supports: "Cialfo's description of its AI assistant in the education workflow.", limitation: 'The page describes product functionality; comparative model quality is not assessed.' },
  { id: 'unifrog-about', publisher: 'Unifrog', title: 'About Unifrog', url: 'https://www.unifrog.org/about', accessed: BENCHMARK_AS_OF, type: 'Official organization page', supports: 'Student exploration and school/counsellor progression workflows described by Unifrog.', limitation: 'Audience and reach descriptions are vendor-provided.' },
  { id: 'commonapp-members', publisher: 'Common App', title: 'Member colleges and universities', url: 'https://www.commonapp.org/explore/', accessed: BENCHMARK_AS_OF, type: 'Official organization page', supports: "Common App's shared college application platform and participating institution directory.", limitation: 'This is application infrastructure, not a directly equivalent study-abroad advisory product.' },
  { id: 'edvoy-apply', publisher: 'Edvoy', title: 'How to apply to universities through Edvoy', url: 'https://edvoy.com/faqs/how-to-apply-to-study-abroad-through-edvoy/', accessed: BENCHMARK_AS_OF, type: 'Official support documentation', supports: 'Vendor-described course discovery, application steps, documents and application tracking.', limitation: 'The workflow description is vendor-published; admission-prospect labels are not independently validated here.' },
];

export const competitorProfiles: CompetitorProfile[] = [
  { name: 'Studyportals', segments: ['student', 'institution'], focus: 'Global programme discovery and institution-facing market insight.', capabilities: ['Large programme discovery catalogue (vendor-reported reach)', 'Institutional demand and portfolio analytics'], evidence: ['studyportals-about', 'studyportals-insights'], response: 'Differentiate on field-level provenance, visible freshness and a persistent student decision workflow; do not compete on raw catalogue size.' },
  { name: 'ApplyBoard', segments: ['student', 'agency'], focus: 'Recruitment-partner search and application operations.', capabilities: ['Partner programme search and eligibility filters', 'Application submission and journey tracking', 'Document checks and adjacent student services'], evidence: ['applyboard-partners'], response: 'Build a network-neutral agency record of tasks and external-channel status; do not claim access to partner institutions or direct submission.' },
  { name: 'IDP Education', segments: ['student'], focus: 'Human-led international education counselling and student support.', capabilities: ['Counselling and course selection', 'Application, scholarship and journey support described for Bangladesh'], evidence: ['idp-bangladesh'], response: 'Keep self-service research and planning useful, show the source behind each decision, and make any human handoff explicit.' },
  { name: 'Yocket', segments: ['student'], focus: 'Student discovery with paid, higher-touch admissions support.', capabilities: ['Premium counselling and application-support offering', 'Student-facing planning and document assistance'], evidence: ['yocket-premium'], response: 'Make service scope, evidence, history and human review boundaries visible; do not compare unverified regional prices.' },
  { name: 'Study Beyond', segments: ['agency', 'student'], focus: 'Bangladesh-relevant agency workflow and application tracking.', capabilities: ['Partner portal and student application tracking', 'Agency-oriented workflow positioning'], evidence: ['studybeyond-tracking'], response: 'Prioritize consent-first, cross-network case tracking that remains useful when submission happens outside ProofPath.' },
  { name: 'Leverage Edu', segments: ['student'], focus: 'Broad study-abroad services across admissions and onward support.', capabilities: ['Admissions guidance', 'Finance, housing, visa and career services described by the vendor'], evidence: ['leverage-home'], response: 'Keep third-party services clearly bounded and unactivated until contracts, terms and privacy review are in place.' },
  { name: 'Cialfo', segments: ['student', 'institution'], focus: 'School and counsellor progression workflows with AI assistance.', capabilities: ['Counsellor and student workflow tooling', 'Saige AI assistant described in product documentation'], evidence: ['cialfo-saige'], response: "Ground assistance in published catalogue data and the signed-in student's own workspace; expose provenance and uncertainty." },
  { name: 'Unifrog', segments: ['student', 'institution'], focus: 'School-led careers and education progression platform.', capabilities: ['Student exploration and application preparation', 'Teacher and counsellor progression workflows'], evidence: ['unifrog-about'], response: 'Focus on international-study continuity and evidence-backed decisions while keeping school/institution sharing consent-gated.' },
  { name: 'Common App', segments: ['student', 'infrastructure'], focus: 'Shared application infrastructure for participating institutions.', capabilities: ['Common application workflow for member institutions', 'Institution directory and application guidance'], evidence: ['commonapp-members'], response: 'Link to official submission channels and record student-reported progress; do not imply a Common App integration.' },
  { name: 'Edvoy', segments: ['student'], focus: 'Course discovery and application journey with digital support.', capabilities: ['Course search and application workflow described by the vendor', 'Document checklist and progress tracking'], evidence: ['edvoy-apply'], response: 'Keep matching explanations tied to stated rules and sources, with missing information visible rather than predicted admission chances.' },
];

export const proofPathStatus = [
  { area: 'Student planning workspace', status: 'PARTIAL', evidence: 'Current source includes account-scoped profile, tasks, applications, Pathfinder, budget and document modules; full lifecycle remains fragmented.' },
  { area: 'Catalogue and source provenance', status: 'IMPLEMENTED BUT UNVERIFIED', evidence: 'Published catalogue APIs and research review controls exist; inventory coverage and source freshness vary by record.' },
  { area: 'Evidence Passport', status: 'PARTIAL', evidence: 'Source links, retrieval context and human-review history exist in parts of the product; a unified public field-level passport is not complete.' },
  { area: 'Agency/institution tenancy', status: 'MISSING IN THIS CHECKOUT', evidence: 'The verified merged source inspected for this audit has migrations through 0037 and no workspace membership routes. The referenced V30 archive was unavailable.' },
  { area: 'Live AI/search/email providers', status: 'IMPLEMENTED BUT UNVERIFIED', evidence: 'Provider adapters exist in source. This local audit did not use live credentials or send external requests.' },
  { area: 'Paid plans and checkout', status: 'DISABLED', evidence: 'Plan metadata and commercial admin foundations exist; public API reports checkoutEnabled=false and paidFeaturesEnabled=false.' },
];

export const integrationReadiness = [
  { system: 'PostgreSQL catalogue retrieval', status: 'LOCAL FOUNDATION', boundary: 'Local disposable database verified; shared cloud state was not inspected or changed in this V30 work.' },
  { system: 'AI provider adapters', status: 'CONFIGURATION REQUIRED', boundary: 'Credentials, provider terms, quota and live response quality require owner-controlled deployment verification.' },
  { system: 'Search and extraction providers', status: 'UNVERIFIED', boundary: 'No paid or credentialed provider usage was made for this audit.' },
  { system: 'Transactional email', status: 'UNVERIFIED', boundary: 'No external message was sent; forms persist for manual review where configured.' },
  { system: 'Payments', status: 'DISABLED', boundary: 'No live checkout, payment credentials or billing action is available in this comparison.' },
];
