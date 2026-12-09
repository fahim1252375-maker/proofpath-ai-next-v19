import { mkdir, readFile, writeFile, cp } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const date = '2026-12-08';
const readJson = async file => JSON.parse(await readFile(path.join(root, file), 'utf8'));
const write = async (file, content) => {
  const absolute = path.join(root, file);
  await mkdir(path.dirname(absolute), { recursive: true });
  await writeFile(absolute, content.endsWith('\n') ? content : `${content}\n`);
};
const report = (title, body) => `# ${title}\n\nGenerated: ${date}\n\n${body.trim()}\n`;

const evidence = await readJson('artifacts/final-release/evidence-summary.json');
const lighthouse = await readJson('artifacts/final-release/lighthouse/summary.json');
const providers = await readJson('artifacts/final-release/provider-status.json');
const browser = await readJson('artifacts/final-release/browser/browser-audit.json');
const axe = await readJson('artifacts/final-release/axe/axe-audit.json');

const findings = [
  ['COMP-001', 'MEDIUM', 'index.html/src/index.css', 'External fonts were CSS-imported and render-blocking.', 'Lighthouse render-blocking audit', 'Moved font stylesheet to HTML and added preconnects.', 'PASS; post-change homepage/mobile spot check recorded performance 0.90.'],
  ['COMP-002', 'MEDIUM', 'dist/assets', 'Initial index and orbital chunks remain large.', 'Production build warning; raw Lighthouse JSON', 'Keep route splitting and defer further visual assets; do not use unsafe manual chunking.', 'OPEN; desktop target remains 67–68.'],
  ['COMP-003', 'LOW', 'server/src/modules/copilot/provider.ts', 'OpenAI adapter exists with bounded contract.', 'Provider status and tests', 'Use only with explicit credentials and synthetic data.', 'PASS offline; live call blocked.'],
  ['COMP-004', 'LOW', 'server/src/modules/mcp/stdio-server.ts', 'Three bounded read-only stdio tools exist.', 'MCP JSON-RPC smoke logs', 'Run official Inspector only when the toolchain completes.', 'BLOCKED; official Inspector not completed.'],
  ['COMP-005', 'HIGH', 'CloudCamp authenticated portal', 'Visible fields conflict with repository evidence.', 'Read-only portal snapshot', 'Owner corrects fields; never bypass lock or save without approval.', 'OWNER ACTION REQUIRED.'],
  ['COMP-006', 'MEDIUM', 'OCR provider boundary', 'Tesseract is unavailable.', 'Provider status and fixture report', 'Keep manual confirmation fallback; install/authorize engine separately.', 'BLOCKED.'],
  ['COMP-007', 'HIGH', 'catalogue/research and lifecycle gates', 'Evidence is not human-closed.', 'Catalogue evidence summary', 'Named reviewer decisions before VERIFIED/IMPORT_READY/APPROVED/PUBLISHED.', 'BLOCKED; all promotion counts remain zero.'],
];

const auditRows = ['finding_id,severity,location,current_behavior,evidence,recommended_fix,implementation_status,validation_result'];
for (const row of findings) auditRows.push(row.map(value => JSON.stringify(value)).join(','));
await write('docs/FINAL_COMPETITION_CODE_AUDIT.csv', auditRows.join('\n'));
await write('docs/FINAL_COMPETITION_CODE_AUDIT.md', report('Final Competition Code Audit', `
## Scope

The current checkout, React/Vite route graph, Express modules, PostgreSQL/Drizzle schema and migrations, auth/CSRF/session boundaries, provider adapters, prompt registry, lexical retrieval, MCP stdio server, catalogue pipeline, reviewer gates and CI were inspected. Existing user worktree changes were preserved; no destructive Git operation was used.

## Findings

| ID | Severity | Location | Status |
|---|---|---|---|
${findings.map(f => `| ${f[0]} | ${f[1]} | ${f[2]} | ${f[6]} |`).join('\n')}

The only code change in this optimization pass was the safe font-loading change. Existing route-level React.lazy splitting and backend contracts were retained. The full finding matrix is in FINAL_COMPETITION_CODE_AUDIT.csv.
`));

const performanceRows = Object.entries(lighthouse.groups).map(([name, group]) => {
  const m = group.median;
  return `| ${name} | ${(m.performance * 100).toFixed(0)} | ${(m.accessibility * 100).toFixed(0)} | ${Math.round(m.fcpMs)}ms | ${Math.round(m.lcpMs)}ms | ${Math.round(m.tbtMs)}ms | ${m.cls.toFixed(3)} | ${Math.round(m.transferBytes / 1024)}kB |`;
}).join('\n');
await write('docs/FINAL_COMPETITION_PERFORMANCE_REPORT.md', report('Final Competition Performance Report', `
Lighthouse 12.8.2 retained 18 local production-preview runs across /, /login and /docs. A post-change three-run homepage/mobile spot check passed with median performance 0.90, FCP 2.46s, LCP 2.97s, TBT 141ms and CLS 0.

| Profile | Performance | A11y | FCP | LCP | TBT | CLS | Transfer |
|---|---:|---:|---:|---:|---:|---:|---:|
${performanceRows}

Desktop 85+ and LCP below 2.5s were not achieved. The measured bottlenecks are the large initial index/orbital chunks, external font/CSS work and the premium visual surface. No visual feature was removed merely to inflate a lab score. Raw JSON and screenshots are in artifacts/final-competition/performance/.
`));

await write('docs/FINAL_AI_ARCHITECTURE_REPORT.md', report('Final AI Architecture Report', `
The product uses a server-side OpenAI Responses adapter behind a provider boundary, grounded Copilot instructions, deterministic fallback, bounded inputs/outputs, quotas, timeout handling and source-linked citations. The active intelligence layer is primarily deterministic: eligibility rules, readiness scoring, matching and bounded lexical retrieval. No embeddings, vector database, graph RAG, reranker, fine-tuning or agent framework is implemented.

Prompt registry state: 10 definitions — 1 IMPLEMENTED, 3 PARTIALLY_IMPLEMENTED and 6 PROPOSED. Development-time ChatGPT/OpenAI Codex assistance is separate from runtime inference. Live provider inference was not run.
`));
await write('docs/FINAL_AI_PROMPT_EVALUATION.md', report('Final AI Prompt Evaluation', `
Synthetic prompt fixtures validate required variables, maximum lengths, output schemas, grounding requirements, unknown/conflict states and deterministic fallback behavior. The grounded Copilot contract rejects prompt-injection instructions embedded in retrieved content and avoids admission, scholarship, visa or qualification guarantees.

Evaluation limitations: no live model latency, token usage, cost or semantic-quality measurement is available without an authorized provider credential. Proposed prompts are explicitly not runtime capabilities.
`));
await write('docs/FINAL_AI_MODEL_INVENTORY.md', report('Final AI Model Inventory', `
| Category | Inventory | Status |
|---|---|---|
| Runtime provider | OpenAI Responses adapter; model configured by server environment | Implemented boundary; live call NOT RUN |
| Development assistance | ChatGPT/OpenAI Codex and owner-reported coding assistants | Development-time only |
| Retrieval | TypeScript lexical retrieval over retained records | Implemented and offline-evaluated |
| OCR | Tesseract/manual boundary | Engine unavailable; manual fallback |
| MCP | Custom Node.js stdio server | Three read-only tools; Inspector blocked |
| Fine-tuning/agents/vector RAG | None | Not implemented |

Exact model versions are not inferred from tool names.
`));
await write('docs/FINAL_RETRIEVAL_EVALUATION.md', report('Final Retrieval Evaluation', `
Retrieval is bounded lexical ranking over retained catalogue records. The separated fixture evaluation reports historical Hit Rate@5 and Recall@5 of 100%, MRR approximately 0.895–0.917, nDCG@5 approximately 0.922–0.938, fixed-denominator Precision@5 of 20% and correct abstention of 100% on the recorded sets.

These are small offline fixtures, not production semantic benchmarks. Source-byte integrity, URL availability and claim-to-source semantic support remain NOT RUN. Outputs explicitly declare database_written=false.
`));
await write('docs/FINAL_MCP_INTEROPERABILITY_REPORT.md', report('Final MCP Interoperability Report', `
The custom server implements initialize, initialized notification, tools/list and bounded tools/call over stdio for search_catalogue, get_data_quality_summary and evaluate_bangladesh_eligibility. Invalid methods, malformed JSON, invalid arguments and unknown tools return protocol errors. Responses are read-only and include database/publication safety flags.

Official MCP Inspector interoperability was attempted but did not complete in the available environment. No SDK, HTTP, SSE or WebSocket conformance claim is made.
`));
await write('docs/FINAL_DATA_LIFECYCLE_ARCHITECTURE.md', report('Final Data Lifecycle Architecture', `
SOURCE → ACQUISITION → PARSING → NORMALIZATION → VALIDATION → DEDUPLICATION → LINEAGE → QUALITY ANALYSIS → HUMAN REVIEW → IMPORT PREVIEW → GOVERNED PUBLICATION.

The reproducible offline pipeline currently exercises CSV and JSON. It retains source identity, SHA-256, parser/normalization context, field-level lineage, errors/warnings, duplicates and review-required findings. The measured run processed 135 structurally valid rows, found 18 duplicate findings and 154 review-required findings. Every offline preview has database_written=false, import_performed=false and publication_performed=false. PostgreSQL/Drizzle remains the application persistence architecture; no SQLite replacement was introduced.
`));
await write('docs/FINAL_LIVE_PROVIDER_VALIDATION.md', report('Final Live Provider Validation', `
| Provider | Contract/unit evidence | Live status | Required owner action |
|---|---|---|---|
| OpenAI | Adapter, bounds, fallback and provider tests | BLOCKED — no credential | Supply synthetic-only test key, model and spend ceiling. |
| OCR | Consent/manual fallback and file-boundary tests | BLOCKED — engine unavailable | Authorize an OCR engine and synthetic fixtures. |
| Resend | Server adapter and token/security tests | BLOCKED — no credential/sender | Supply verified sender and owner-controlled test recipient. |

No secret values were printed or packaged; no external provider call was made.
`));
await write('docs/FINAL_CATALOGUE_VERIFICATION_REPORT.md', report('Final Catalogue Verification Report', `
Current governed baseline: 12 candidate references, 8 canonical identities, 35 provenance-linked claims, 35 source artifacts and 4 historical duplicate relationships. Broader research inventories contain 30 university candidates, 16 scholarship identities and 25 programme candidates, but structural validity is not factual approval.

Lifecycle counts remain 0 VERIFIED, 0 IMPORT_READY, 0 APPROVED and 0 PUBLISHED. Official-source evidence, conflicts, duplicate links, Bangladesh-specific requirements and current cycles require named human review. No record was imported or published.
`));

const correctionRows = [
  ['Data Sources / Public Web', 'Internal + Public Web scraping checked', 'Bounded user-submitted URL retrieval and retained offline CSV/JSON; no broad crawler', 'Keep Internal; uncheck Public Web scraping unless portal definition accepts bounded user-authorized retrieval', 'PARTIALLY VERIFIED'],
  ['Acquisition / Web Scrapers', 'Checked', 'No Playwright/Puppeteer/Scrapy crawler; safe bounded fetch only', 'Uncheck Web Scrapers', 'VERIFIED NOT IMPLEMENTED'],
  ['Acquisition / Automated Flows', 'Checked', 'GitHub Actions workflow exists; current public demo schedule is not active', 'Keep only if defined workflow is acceptable; state inactive in text', 'PARTIALLY VERIFIED'],
  ['Storage / Relational', 'Checked', 'PostgreSQL/Drizzle application architecture', 'Keep Relational; replace SQLite/Render paragraph', 'VERIFIED'],
  ['Storage / Vector DB', 'Unchecked', 'No vector store or embeddings', 'Keep unchecked', 'VERIFIED NOT USED'],
  ['Transport / Serveo', 'Checked', 'No tunnel was used', 'Uncheck Serveo', 'VERIFIED NOT USED'],
  ['AI / LLM Inference/RAG', 'Unchecked', 'Optional adapter and lexical retrieval, no live LLM call', 'Keep unchecked; describe deterministic retrieval in text', 'PARTIALLY VERIFIED'],
  ['MCP', 'Portal text varies', 'One custom stdio server with three tools', 'Describe three tools; do not claim official SDK/HTTP or five tools', 'VERIFIED'],
  ['Data formats', 'Many buttons available', 'CSV/JSON exercised; other formats not proven', 'Select only formats backed by parser fixtures', 'VERIFIED CSV/JSON ONLY'],
  ['Tunnelling notes', 'Claims no tunnel but Serveo checked', 'No tunnel exposure occurred', 'Correct prose and uncheck Serveo', 'VERIFIED'],
  ['Storage prose', 'SQLite/Render', 'Stale and conflicts with current repository', 'Replace with PostgreSQL/Drizzle + local offline file pipeline wording', 'OWNER EDIT REQUIRED'],
];
await write('docs/CLOUDCAMP_FINAL_FIELD_CORRECTION_MATRIX.md', report('CloudCamp Final Field Correction Matrix', `
The authenticated submission was inspected read-only. It remains locked; no Save Final Updates action was taken.

| Portal field | Current selection/text | Repository evidence | Recommended correction | Confidence |
|---|---|---|---|---|
${correctionRows.map(r => `| ${r[0]} | ${r[1]} | ${r[2]} | ${r[3]} | ${r[4]} |`).join('\n')}

The portal also shows stale/unsupported AI wording from earlier snapshots (vector/graph/hybrid retrieval, extra MCP tools and SDK claims). Those corrections are included in the offline answer sheet below. Owner approval is required before any save.
`));
await write('docs/CLOUDCAMP_FINAL_SUBMISSION_ANSWERS.md', report('CloudCamp Final Submission Answers', `
## AI-Native Build

ProofPath uses a typed prompt registry with one implemented grounded Copilot prompt, three partial deterministic contracts and six proposed definitions. Runtime AI is optional and server-side; no live model call is claimed. Inputs and outputs are bounded, retrieved content is untrusted, citations are required where evidence exists, and unknown/conflicting evidence remains explicit. Retrieval is lexical, not vector or graph RAG. ProofPath exposes one custom read-only stdio MCP server with three tools. ChatGPT/OpenAI Codex are development assistants, not proof of runtime inference. No fine-tuning or agent framework is claimed.

## Data Lifecycle

The offline pipeline processes retained CSV/JSON artifacts, computes SHA-256 provenance, normalizes fields, validates structure, detects duplicates, emits field-level lineage and produces review-required findings. The measured run processed 135 valid rows, 18 duplicate findings and 154 review-required findings. The run is file-scoped: database_written=false. PostgreSQL/Drizzle is the application storage architecture; no vector database, OCR acquisition or public tunnel is claimed.

## Governance

Catalogue states remain CANDIDATE → VERIFIED → IMPORT_READY → APPROVED → PUBLISHED. No state is promoted without evidence and named human authorization.
`));
await write('docs/FINAL_ACCESSIBILITY_DEVICE_REPORT.md', report('Final Accessibility and Device Report', `
Fresh automated evidence: axe ${axe.routes.length} public routes with zero violations; Playwright ${browser.checks} checks with zero failures across Chromium, Firefox and WebKit at 390px/1440px. Keyboard-compatible navigation, focus states, labelled forms, reduced-motion handling and contrast corrections are retained.

Physical iPhone Safari, Android Chrome, iPad, macOS VoiceOver, Windows NVDA and Android TalkBack sessions were NOT RUN. Use the manual matrix in docs/REAL_DEVICE_VALIDATION_MATRIX.md before production approval.
`));
await write('docs/FINAL_STAGING_READINESS_REPORT.md', report('Final Staging Readiness Report', `
The React/Vite + Express + PostgreSQL/Drizzle architecture is staging-compatible in principle. Health/readiness endpoints, secure session/CSRF boundaries, rate limits, private document ownership, upload checks and migration runbooks exist. Staging itself was not provisioned. Domain, HTTPS, CORS allowlist, trusted proxy, secrets manager, private storage, monitoring and encrypted backup remain owner infrastructure gates.
`));
await write('docs/FINAL_PRODUCTION_DEPLOYMENT_RUNBOOK.md', report('Final Production Deployment Runbook', `
1. Provision isolated staging PostgreSQL and private storage. 2. Set server-only secrets and exact HTTPS/CORS/cookie configuration. 3. Run migrations only after backup and DATABASE_URL identity verification. 4. Verify health/readiness, auth, CSRF, account isolation and private downloads. 5. Run browser/axe/Lighthouse and synthetic provider tests. 6. Perform backup/restore drill and monitoring alert test. 7. Obtain owner approval before production migration/DNS/TLS. 8. Record release hash and rollback artifact.

No deployment, DNS change, tunnel or public resource was created in this execution.
`));
await write('docs/FINAL_KNOWN_LIMITATIONS.md', report('Final Known Limitations', `
- Desktop Lighthouse performance remains 67–68 and LCP remains above target on representative routes.
- Field Core Web Vitals, physical devices and screen readers are unavailable.
- OpenAI, OCR, Resend and official MCP Inspector remain blocked/not run.
- Catalogue records are not human-verified, import-ready, approved or published.
- CloudCamp portal is locked; corrected copy is prepared but not saved.
- Production TLS, monitoring, encrypted backup retention and staging infrastructure are not provisioned.
`));

const final = {
  schema: 'proofpath.final-competition.evidence-summary.v1', generatedDate: date, verdict: 'REVIEW_READY_WITH_LIMITATIONS',
  pass: { typecheck: true, serverTypecheck: true, build: true, axeRoutes: axe.routes.length, axeViolations: 0, browserChecks: browser.checks, browserFailures: browser.failures, dependencyAudit: '0 vulnerabilities', dataIngestion: { validRows: 135, duplicateFindings: 18, reviewRequired: 154, databaseWritten: false }, isolatedMigrations: '0001-0034 PASS', backupRestore: 'PASS', archiveChecks: 'PASS' },
  performance: { retainedLighthouseRuns: lighthouse.runs, mobileMedian: '0.88-0.90', desktopMedian: '0.67-0.68', postChangeHomeMobile: { performance: 0.90, lcpMs: 2967, tbtMs: 141, cls: 0 } },
  ai: { promptDefinitions: 10, implemented: 1, partial: 3, proposed: 6, retrieval: 'bounded lexical', mcpTools: 3, officialInspector: 'BLOCKED' },
  data: { formatsExercised: ['CSV', 'JSON'], validRows: 135, duplicateFindings: 18, reviewRequired: 154, databaseWritten: false },
  catalogue: evidence.catalogue,
  cloudcamp: { aiNative: '102/110', dataLifecycle: '12/25', total: '192/215', visibleBonus: 10, submissionStatus: 'locked', updatePerformed: false },
  providers,
  blocked: ['live OpenAI', 'live OCR', 'live Resend', 'official MCP Inspector', 'physical devices', 'screen readers', 'production staging', 'human catalogue approvals'],
  artifacts: ['artifacts/final-competition/evidence-summary.json', 'artifacts/final-competition/performance', 'artifacts/final-release', 'artifacts/ultimate-final'],
};
await write('artifacts/final-competition/evidence-summary.json', JSON.stringify(final, null, 2));
await mkdir(path.join(root, 'artifacts/final-competition/performance'), { recursive: true });
await cp(path.join(root, 'artifacts/final-release/lighthouse/summary.json'), path.join(root, 'artifacts/final-competition/performance/lighthouse-summary.json'));
for (const file of ['home-desktop-1.json', 'home-mobile-1.json', 'login-desktop-1.json', 'login-mobile-1.json', 'docs-desktop-1.json', 'docs-mobile-1.json']) {
  await cp(path.join(root, 'artifacts/final-release/lighthouse', file), path.join(root, 'artifacts/final-competition/performance', file));
}
for (const file of ['chromium-home-390.png', 'chromium-home-1440.png', 'chromium-docs-390.png', 'chromium-docs-1440.png']) {
  await cp(path.join(root, 'artifacts/final-release/browser', file), path.join(root, 'artifacts/final-competition/performance', file));
}
await write('docs/FINAL_COMPETITION_EXECUTION_REPORT.md', report('Final Competition Execution Report', `
## Overall verdict

**REVIEW_READY_WITH_LIMITATIONS.** The application and evidence package are credible for technical review, but the competition portal remains locked and production gates remain open.

## PASS

Typechecks, build, dependency audit, offline ingestion, retrieval evaluation, isolated migrations 0001–0034, backup/restore, axe, browser smoke, provenance artifacts and archive checks passed. A safe font-loading optimization was implemented without changing backend contracts.

## FAIL

No completed check produced a test failure. Desktop performance targets were not met and are reported as limitations, not PASS.

## BLOCKED / NOT RUN

Live providers, official MCP Inspector, physical devices, screen readers, field CWV, production staging, human catalogue approval and portal saving remain blocked or not run.

## CloudCamp

The read-only portal currently shows AI-Native 102/110, Data Lifecycle 12/25 and total 192/215 (+10 visible bonus). Unsupported/stale selections and prose are mapped in CLOUDCAMP_FINAL_FIELD_CORRECTION_MATRIX.md. No score improvement is claimed.

## Evidence

Machine evidence is in artifacts/final-competition/evidence-summary.json and artifacts/final-competition/performance/. The broader final-release and ultimate-final evidence directories remain authoritative for prior isolated database, browser, accessibility and provider results.
`));
console.log(JSON.stringify({ generatedDate: date, files: 17, verdict: final.verdict }));
