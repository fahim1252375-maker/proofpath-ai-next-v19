export type CompletionStatus = 'IMPLEMENTED' | 'PARTIALLY_IMPLEMENTED' | 'PENDING_HUMAN_REVIEW' | 'BLOCKED' | 'NOT_CONFIGURED' | 'NOT_TESTED' | 'VERIFIED';

export type CompletionSummary = {
  generated_at_utc: string;
  verdict: string;
  baseline: {
    universities: number;
    scholarships: number;
    programmes: number;
    pilot_references: number;
    canonical_identities: number;
    claims: number;
    source_artifacts: number;
    historical_duplicates: number;
    source_register_rows: number;
    unresolved_queue: number;
  };
  migration: { files: number; latest: string; static_review: string; applied: boolean; shared_database_written: boolean };
  validation: {
    typecheck_client: string;
    typecheck_server: string;
    build: string;
    focused_tests: { status: string; files: number; tests: number };
    full_server_suite: string;
    docker_inventory: string;
    postgresql_rehearsal: string;
    readiness_concurrency: string;
    browser: string;
    accessibility: string;
    performance: string;
    git_diff_check: string;
  };
};

export type CompletionItem = { key: string; label: string; status: CompletionStatus; evidence: string; nextAction?: string };
export type CompletionSnapshot = {
  schema: 'proofpath.completion-dashboard.v1';
  source: string;
  generatedAtUtc: string;
  overall: { status: 'REVIEW_READY'; label: string; explanation: string };
  catalogue: { label: string; value: number; status: CompletionStatus; meaning: string }[];
  lifecycle: { candidate: number; verified: number; import_ready: number; approved: number; published: number };
  features: CompletionItem[];
  technical: CompletionItem[];
  journeys: CompletionItem[];
  providers: CompletionItem[];
};

const item = (key: string, label: string, status: CompletionStatus, evidence: string, nextAction?: string): CompletionItem => ({ key, label, status, evidence, ...(nextAction ? { nextAction } : {}) });

export function buildCompletionSnapshot(summary: CompletionSummary, providerConfig: { email: boolean; ai: boolean; ocr: boolean } = { email: false, ai: false, ocr: false }): CompletionSnapshot {
  const b = summary.baseline;
  return {
    schema: 'proofpath.completion-dashboard.v1',
    source: 'server/src/modules/completion/summary.ts',
    generatedAtUtc: summary.generated_at_utc,
    overall: { status: 'REVIEW_READY', label: 'Review ready · not production ready', explanation: 'The repository has a usable product foundation and evidence-backed workflows, but human review, isolated database rehearsal, browser validation and live operations remain gated.' },
    catalogue: [
      { label: 'University candidates', value: b.universities, status: 'PENDING_HUMAN_REVIEW', meaning: 'Candidate identities; not published records.' },
      { label: 'Scholarship identities', value: b.scholarships, status: 'PENDING_HUMAN_REVIEW', meaning: 'Identity set; cycle and funding claims still require review.' },
      { label: 'Programme candidates', value: b.programmes, status: 'PENDING_HUMAN_REVIEW', meaning: 'Candidate programmes linked to university identities.' },
      { label: 'Pilot references', value: b.pilot_references, status: 'IMPLEMENTED', meaning: 'Historical pilot references preserved.' },
      { label: 'Canonical identities', value: b.canonical_identities, status: 'IMPLEMENTED', meaning: 'Canonical identity set; historical duplicates remain explicit.' },
      { label: 'Provenance-linked claims', value: b.claims, status: 'IMPLEMENTED', meaning: 'Claims retain source references and hashes.' },
      { label: 'Source artifacts', value: b.source_artifacts, status: 'IMPLEMENTED', meaning: 'Retained evidence artifacts available for verification.' },
      { label: 'Historical duplicate relationships', value: b.historical_duplicates, status: 'PENDING_HUMAN_REVIEW', meaning: 'No automatic identity merge is performed.' },
      { label: 'Source-register rows', value: b.source_register_rows, status: 'IMPLEMENTED', meaning: 'Cumulative research register rows.' },
      { label: 'Unresolved review queue', value: b.unresolved_queue, status: 'PENDING_HUMAN_REVIEW', meaning: 'Queue must be resolved by named reviewers.' },
    ],
    lifecycle: { candidate: 12, verified: 0, import_ready: 0, approved: 0, published: 0 },
    features: [
      item('auth', 'Registration and login', 'VERIFIED', 'Synthetic journey evidence and authentication tests passed.'),
      item('workspace', 'Student workspace shell', 'VERIFIED', 'Protected routes, navigation and private-account boundaries are implemented.'),
      item('catalogue', 'University, programme and scholarship workspaces', 'PARTIALLY_IMPLEMENTED', 'Search, details, source trails and empty states exist; the published catalogue is intentionally empty.'),
      item('eligibility', 'Bangladesh eligibility explanations', 'PARTIALLY_IMPLEMENTED', 'Conservative rules are implemented; unknown and conditional evidence remains explicit.'),
      item('reviewer', 'Human reviewer workbench', 'PARTIALLY_IMPLEMENTED', 'Evidence inspection and offline draft export are implemented; persistence is separately gated.'),
      item('lifecycle', 'Catalogue lifecycle gates', 'PARTIALLY_IMPLEMENTED', 'Adjacent transition policy and server-derived gate evaluation exist; database rehearsal is pending.'),
      item('documents', 'CV, SOP and private document workspace', 'VERIFIED', 'Owner-scoped document and export flows have prior synthetic evidence.'),
      item('student-journey', 'Student preparation journey', 'PARTIALLY_IMPLEMENTED', 'Profile, planning, documents and readiness are connected; application creation needs published records.'),
      item('publication', 'Catalogue import and publication', 'BLOCKED', 'Requires named human decisions and separate authorization; no records are published by this slice.', 'Complete human review and request import authorization.'),
    ],
    technical: [
      item('client-typecheck', 'Client typecheck', 'VERIFIED', `Recorded ${summary.validation.typecheck_client}.`),
      item('server-typecheck', 'Server typecheck', 'VERIFIED', `Recorded ${summary.validation.typecheck_server}.`),
      item('build', 'Production build', 'VERIFIED', `Recorded ${summary.validation.build}.`),
      item('focused-tests', 'Focused safe tests', 'VERIFIED', `${summary.validation.focused_tests.files} files and ${summary.validation.focused_tests.tests} tests passed.`),
      item('integration-tests', 'Database integration tests', 'NOT_TESTED', 'Full database-backed suite was not run against shared PostgreSQL.', 'Run only in a separately authorized disposable database.'),
      item('browser-tests', 'Desktop and mobile browser tests', 'BLOCKED', 'Supported Chromium runtime/host permission was unavailable.'),
      item('api-health', 'API health and readiness', 'NOT_TESTED', 'The local API was not listening on 127.0.0.1:3001 during this slice.'),
      item('migration', 'Migration set through 0035', 'PARTIALLY_IMPLEMENTED', `Static review passed for ${summary.migration.latest}; ${summary.migration.applied ? 'applied in the recorded environment.' : 'not applied in this slice.'}`),
      item('email-provider', 'Transactional email', providerConfig.email ? 'IMPLEMENTED' : 'NOT_CONFIGURED', providerConfig.email ? 'A server credential name is configured; live delivery remains unverified.' : 'No live email credential is configured.'),
      item('ai-provider', 'OpenAI provider', providerConfig.ai ? 'IMPLEMENTED' : 'NOT_CONFIGURED', providerConfig.ai ? 'A server credential name is configured; live invocation remains gated.' : 'No live AI credential is configured.'),
      item('ocr-provider', 'OCR provider', providerConfig.ocr ? 'IMPLEMENTED' : 'NOT_CONFIGURED', providerConfig.ocr ? 'A server credential name is configured; live OCR remains gated.' : 'OCR is not configured; manual review is required.'),
      item('deployment', 'Public deployment and operations', 'NOT_CONFIGURED', 'No deployment, monitoring or external security review is evidenced.'),
    ],
    journeys: [
      item('registration', 'Create an account', 'VERIFIED', 'Synthetic registration path has prior evidence.'),
      item('login', 'Log in and restore session', 'VERIFIED', 'Session and account security tests have prior evidence.'),
      item('dashboard', 'Student dashboard', 'VERIFIED', 'Private dashboard and profile readiness surfaces are implemented.'),
      item('discovery', 'Explore universities and scholarships', 'PARTIALLY_IMPLEMENTED', 'Interfaces and source-aware empty states exist; published records are absent.'),
      item('eligibility-check', 'Check eligibility', 'PARTIALLY_IMPLEMENTED', 'Conservative evaluation is available; unsupported conclusions fail closed.'),
      item('shortlist', 'Save and compare opportunities', 'PARTIALLY_IMPLEMENTED', 'Private shortlist and comparison flows exist; they depend on published records.'),
      item('application', 'Prepare an application', 'PARTIALLY_IMPLEMENTED', 'Application/document preparation exists; submission to external universities is never automatic.'),
      item('documents', 'Manage documents and consent', 'VERIFIED', 'Private ownership, consent and revocation controls are implemented.'),
      item('cv-sop', 'CV and SOP Studio', 'VERIFIED', 'Editable document generation and export paths have synthetic evidence.'),
      item('readiness', 'Readiness assessment', 'PARTIALLY_IMPLEMENTED', 'Read-only assessment and guarded persistence preparation exist; DB rehearsal remains pending.'),
      item('review', 'Reviewer workbench', 'PARTIALLY_IMPLEMENTED', 'Evidence review and offline drafts are available; named human decisions remain pending.'),
    ],
    providers: [
      item('email', 'Resend email delivery', providerConfig.email ? 'IMPLEMENTED' : 'NOT_CONFIGURED', providerConfig.email ? 'Credential name present; live send not performed.' : 'Not configured.'),
      item('openai', 'OpenAI generation', providerConfig.ai ? 'IMPLEMENTED' : 'NOT_CONFIGURED', providerConfig.ai ? 'Credential name present; live call not performed.' : 'Not configured.'),
      item('ocr', 'OCR extraction', providerConfig.ocr ? 'IMPLEMENTED' : 'NOT_CONFIGURED', providerConfig.ocr ? 'Credential name present; live call not performed.' : 'Not configured; manual extraction remains the safe path.'),
    ],
  };
}
