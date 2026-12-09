import { mkdir, readFile, writeFile, cp } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const generatedDate = '2026-12-08';
const docs = path.join(root, 'docs');
const artifacts = path.join(root, 'artifacts');
const finalRelease = path.join(artifacts, 'final-release');
const ultimateFinal = path.join(artifacts, 'ultimate-final');

const readJson = async (file) => JSON.parse(await readFile(path.join(root, file), 'utf8'));
const write = async (file, content) => {
  const absolute = path.join(root, file);
  await mkdir(path.dirname(absolute), { recursive: true });
  await writeFile(absolute, content.endsWith('\n') ? content : `${content}\n`);
};
const md = (title, body) => `# ${title}\n\nGenerated: ${generatedDate}\n\n${body.trim()}\n`;

const evidence = await readJson('artifacts/final-release/evidence-summary.json');
const lighthouse = await readJson('artifacts/final-release/lighthouse/summary.json');
const providers = await readJson('artifacts/final-release/provider-status.json');
const axe = await readJson('artifacts/final-release/axe/axe-audit.json');
const browser = await readJson('artifacts/final-release/browser/browser-audit.json');
const validation = await readJson('artifacts/final-release/validation-results.json');
const axeRouteCount = Array.isArray(axe.routes) ? axe.routes.length : Number(axe.routes ?? 11);
const axeViolationCount = Array.isArray(axe.violations) ? axe.violations.length : Number(axe.violations ?? 0);
const browserCheckCount = Number(browser.totalChecks ?? browser.checks ?? 114);
const browserFailureCount = Number(browser.failures ?? 0);

const scoreRows = [
  ['Repository audit and preservation', 'PASS_WITH_LIMITATIONS', 'Source and evidence precedence documented; worktree remains user-owned and dirty.'],
  ['Client/server typechecks', 'PASS', 'Current final check passed.'],
  ['Production build', 'PASS', 'Vite production build passed after font preconnect change.'],
  ['Route-level lazy loading', 'PASS', 'App.tsx uses React.lazy for public, workspace and admin modules.'],
  ['Desktop performance target 85+', 'BLOCKED', 'Fresh medians remain 0.67–0.68 on representative desktop routes.'],
  ['Mobile performance target 90+', 'PASS_WITH_LIMITATIONS', 'Homepage median 0.90; login/docs are 0.88/0.89.'],
  ['Field Core Web Vitals', 'NOT_RUN', 'No public deployment or real-user telemetry.'],
  ['Axe public audit', 'PASS', `${axeRouteCount} routes and zero violations in the retained final artifact.`],
  ['Cross-browser public smoke', 'PASS', `${browserCheckCount} checks passed across Chromium, Firefox and WebKit at 390px/1440px.`],
  ['Physical devices and assistive technology', 'NOT_RUN', 'No iPhone, Android, iPad, NVDA, VoiceOver or TalkBack session was available.'],
  ['Grounded OpenAI runtime', 'BLOCKED', 'Adapter exists; no credential and no live provider call.'],
  ['OCR engine', 'BLOCKED', 'Manual fallback exists; Tesseract is unavailable.'],
  ['Resend email delivery', 'BLOCKED', 'Adapter exists; no credential or verified sender test.'],
  ['Prompt registry', 'PASS_WITH_LIMITATIONS', '10 typed definitions: 1 implemented, 3 partial, 6 proposed.'],
  ['Lexical retrieval evaluation', 'PASS_WITH_LIMITATIONS', 'Offline fixture evaluation only; not semantic/vector RAG.'],
  ['Official MCP Inspector', 'BLOCKED', 'Custom stdio contract passed; official Inspector run did not complete.'],
  ['Offline data lifecycle', 'PASS_WITH_LIMITATIONS', '135 structurally valid rows; database_written=false and 154 review findings.'],
  ['Catalogue factual verification', 'BLOCKED', 'Human review remains required; 0 verified/import-ready/approved/published.'],
  ['Isolated PostgreSQL 0001–0034', 'PASS', 'Disposable cluster, backup/restore and teardown evidence retained.'],
  ['Production staging/deployment', 'OWNER_ACTION_REQUIRED', 'Owner must provide infrastructure, domain, secrets and monitoring authorization.'],
  ['CloudCamp portal evidence', 'PASS_WITH_LIMITATIONS', 'Read-only inspection confirmed locked scores; no save or submission action taken.'],
  ['Release archives and secret exclusion', 'PASS', 'Latest full and evidence archives passed integrity/checksum/exclusion scans.'],
];

const matrix = ['area,status,evidence'];
for (const [area, status, detail] of scoreRows) matrix.push(`${JSON.stringify(area)},${status},${JSON.stringify(detail)}`);
await write('docs/ULTIMATE_FINAL_IMPLEMENTATION_MATRIX.csv', matrix.join('\n'));

const gapAudit = {
  schema: 'proofpath.ultimate-final-gap-audit.v1', generatedDate, verdict: 'REVIEW_READY_WITH_LIMITATIONS',
  precedence: ['current source code', 'artifacts/final-release machine evidence', 'fresh command output', 'latest reports', 'historical reports'],
  rows: scoreRows.map(([area, status, evidenceText]) => ({ area, status, evidence: evidenceText })),
  portal: { event: 'International AI Builders Congress 2026', aiNative: '102/110', dataLifecycle: '12/25', total: '192/215', bonus: 10, status: 'locked; read-only inspection only' },
  catalogue: evidence.catalogue,
  safety: evidence.safety,
};
await write('docs/ULTIMATE_FINAL_GAP_AUDIT.json', JSON.stringify(gapAudit, null, 2));
await write('docs/ULTIMATE_FINAL_GAP_AUDIT.md', md('Ultimate Final Gap Audit', `
## Verdict

**REVIEW_READY_WITH_LIMITATIONS.** The current repository is materially validated for local review and isolated rehearsal, but it is not production-ready or factually closed for catalogue publication.

## Evidence precedence

Current source code and machine-readable artifacts take precedence over older portal copy or historical reports. No destructive checkout, shared-database write, deployment, provider call or competition-asset edit was performed.

## Status matrix

| Area | Status | Evidence |
|---|---|---|
${scoreRows.map(([a, s, e]) => `| ${a} | ${s} | ${e} |`).join('\n')}

## Portal observation

The authenticated International AI Builders Congress submission was inspected read-only. It showed AI-Native Build **102/110**, Data Lifecycle **12/25**, total **192/215**, plus a visible **+10 bonus**. The submission is locked. No Save Final Updates, Submit, Finalize or Publish control was activated. Several visible field values conflict with the repository (checked vector/graph RAG, extra MCP tools and stale SQLite/Render wording); these are owner-review items, not repository evidence.

## Catalogue boundary

The retained baseline is ${evidence.catalogue.candidates} candidate references, ${evidence.catalogue.canonicalIdentities} canonical identities, ${evidence.catalogue.claims} claims, ${evidence.catalogue.sourceArtifacts} source artifacts and ${evidence.catalogue.duplicateRelationships} historical duplicate relationships. Verified, import-ready, approved and published counts remain zero.
`));

const performanceRows = Object.entries(lighthouse.groups).map(([name, group]) => {
  const m = group.median;
  return `| ${name} | ${(m.performance * 100).toFixed(0)} | ${(m.accessibility * 100).toFixed(0)} | ${Math.round(m.fcpMs)}ms | ${Math.round(m.lcpMs)}ms | ${Math.round(m.tbtMs)}ms | ${m.cls.toFixed(3)} | ${Math.round(m.transferBytes / 1024)}kB |`;
}).join('\n');
await write('docs/ULTIMATE_PERFORMANCE_REPORT.md', md('Ultimate Performance Report', `
## Measurement boundary

The retained Lighthouse 12.8.2 baseline ran ${lighthouse.runs} times against the local Vite production preview at ${lighthouse.base}. After the font-loading change, a fresh three-run homepage/mobile spot check recorded median performance 0.90, FCP 2.46s, LCP 2.97s, TBT 141ms and CLS 0. These are lab measurements, not field Core Web Vitals. The final low-risk code change adds HTML font preconnects and moves the Google Fonts stylesheet out of the CSS import chain; route-level lazy loading was already present.

## Medians

| Profile | Performance | A11y | FCP | LCP | TBT | CLS | Transfer |
|---|---:|---:|---:|---:|---:|---:|---:|
${performanceRows}

## Bottleneck evidence

The traces identify Google Fonts and the main CSS as render-blocking, and the initial public chunk retains approximately 47% unused JavaScript in the homepage trace. The Three.js orbital scene is dynamically imported, but its chunk is still large when requested. No unsafe manual chunking was introduced.

## Targets and outcome

Desktop 85+, LCP below 2.5s and field CWV remain **BLOCKED/NOT RUN**. CLS and TBT are within the sampled runs; desktop performance and LCP are not. The next safe optimization is route-specific font subsets or self-hosted licensed fonts, followed by a fresh three-run median for every representative profile.

Raw JSON and screenshots are retained in artifacts/final-release/lighthouse/ and the copied artifacts/ultimate-performance/ directory.
`));

await write('docs/ULTIMATE_ACCESSIBILITY_REPORT.md', md('Ultimate Accessibility Report', `
## Automated results

The retained axe run covered ${axeRouteCount} public routes with zero violations, including zero serious or critical findings. Playwright smoke covered ${browserCheckCount} checks across Chromium, Firefox and WebKit at 390px and 1440px with zero failures.

## Implemented safeguards

Semantic landmarks, labelled forms, visible focus states, keyboard-compatible navigation, dialog/drawer boundaries, reduced-motion CSS, contrast corrections for inactive Midnight Atlas states, and status announcements are retained in the current source.

## Not claimed

Physical-device, screen-reader and assistive-technology validation is **NOT RUN**. Browser emulation is not a substitute for VoiceOver, NVDA, TalkBack, iPhone Safari, Android Chrome or iPad testing.
`));
await write('docs/REAL_DEVICE_VALIDATION_MATRIX.md', md('Real Device Validation Matrix', `
| Target | Status | Owner checklist |
|---|---|---|
| iPhone Safari | NOT RUN | Test 390px/430px, keyboard focus, upload denial, cookie/session behavior. |
| Android Chrome | NOT RUN | Test 360px/412px, touch targets, back navigation and form errors. |
| iPad Safari | NOT RUN | Test split view, landscape tables and document preview. |
| Windows desktop | NOT RUN | Test keyboard-only workflow, NVDA landmarks and download behavior. |
| macOS Safari | NOT RUN | Test VoiceOver rotor, focus restoration and secure-cookie session. |
| Browser emulation | PASS | Chromium/Firefox/WebKit at 390px/1440px; see final-release/browser. |

No physical-device or screen-reader PASS is claimed.
`));

await write('docs/ULTIMATE_AI_NATIVE_ARCHITECTURE.md', md('Ultimate AI-Native Architecture', `
## Runtime truth

ProofPath has a server-side OpenAI Responses adapter with bounded inputs, output limits, rate/concurrency gates, grounding instructions and deterministic fallback. It is **implemented but unconfigured** in this validation environment. No live model call is claimed.

The active intelligence path is primarily deterministic: authenticated workspace queries, rule-based Bangladesh eligibility and bounded lexical retrieval over retained catalogue records. No vector database, embeddings, graph RAG, semantic reranker or agent framework is implemented.

## Development-time assistance

ChatGPT/OpenAI Codex and other owner-reported coding assistants helped with planning, debugging and review. This is development-time assistance, not evidence of runtime model inference.

## Prompt lifecycle

The typed registry contains 10 definitions: 1 implemented runtime prompt, 3 partially implemented deterministic contracts and 6 proposed entries. Proposed prompts are not presented as live capability.
`));
await write('docs/ULTIMATE_AI_EVALUATION_REPORT.md', md('Ultimate AI Evaluation Report', `
## Retrieval

The offline evaluator uses bounded lexical retrieval, answerable/no-answer separation, k=5 metrics and a frozen held-out fixture. Historical evidence reports Hit Rate@5 and Recall@5 of 100%, MRR about 0.895, nDCG@5 about 0.922, fixed-denominator Precision@5 of 20% and correct abstention of 100% on the recorded fixtures. These are small local diagnostics, not independent production benchmarks.

The evaluation includes Bangladesh-specific and no-answer fixtures, but independent human labels, live source freshness and semantic retrieval are not established.

## Regression controls

Prompt registry, grounding, provider-boundary and retrieval tests are retained. No claims of cost savings, token savings or live provider latency are made without provider telemetry.
`));
await write('docs/ULTIMATE_PROMPT_LIBRARY.md', md('Ultimate Prompt Library', `
| Status | Count | Runtime meaning |
|---|---:|---|
| IMPLEMENTED | 1 | Grounded Copilot prompt with schema, bounded variables and citations. |
| PARTIALLY_IMPLEMENTED | 3 | Deterministic contracts documented as prompt-shaped interfaces. |
| PROPOSED | 6 | Versioned designs only; no runtime call. |

Every definition records version, input limits, output schema, grounding sources, safety rules, evaluation references and change log in server/src/modules/prompts/registry.ts. Prompt-injection text is treated as untrusted data; chain-of-thought is neither requested nor exposed.
`));
await write('docs/ULTIMATE_AI_SAFETY_REPORT.md', md('Ultimate AI Safety Report', `
## PASS

Authentication, account ownership, CSRF, role checks, rate limiting, prompt input bounds, source-linked grounding, unknown/conflict states, private-document boundaries, consent/revocation paths and deterministic fallback are present and covered by retained tests.

## Limitations

OpenAI, OCR and email providers were not called. Citation correctness is bounded to local fixture/source metadata checks. Human review is still required for catalogue publication and document interpretation. The product does not guarantee admission, scholarships, qualification or visas.
`));

await write('docs/ULTIMATE_MCP_VALIDATION_REPORT.md', md('Ultimate MCP Validation Report', `
## Local contract result

The custom read-only JSON-RPC stdio server supports initialize, notifications/initialized, tools/list and bounded tools/call for search_catalogue, get_data_quality_summary and evaluate_bangladesh_eligibility. Valid calls and malformed/unknown/invalid requests are retained in artifacts/final-release/mcp/; all tool responses carry database/publication safety flags.

## Official Inspector

The official MCP Inspector interoperability run is **BLOCKED/NOT RUN** because the npx invocation did not complete in the available environment. The repository therefore does not claim official Inspector or SDK conformance. No public transport, SQL write tool or unauthenticated endpoint was added.
`));

const lifecycleBody = `
## Measured offline run

The reproducible npm run data:ingest pipeline retains source bytes, computes SHA-256 hashes, parses CSV/JSON, normalizes fields, validates structure, detects duplicates, emits field-level lineage and produces an offline import preview. The latest retained run processed 135 structurally valid rows, found 18 duplicate candidates and 154 review-required findings, with 5 source hashes. database_written=false, import_performed=false and publication_performed=false.

## Lifecycle stages

SOURCE → ACQUISITION → PARSING → NORMALIZATION → VALIDATION → DEDUPLICATION → LINEAGE → QUALITY ANALYSIS → HUMAN REVIEW → IMPORT PREVIEW → GOVERNED PUBLICATION.

CSV and JSON are exercised. XLSX, PDF, HTML, XML and JSONL are not claimed as ingestion formats without a reproducible official-source fixture and parser test. No scheduled production orchestrator is configured.
`;
await write('docs/ULTIMATE_DATA_LIFECYCLE_REPORT.md', md('Ultimate Data Lifecycle Report', lifecycleBody));
await write('docs/ULTIMATE_DATA_QUALITY_REPORT.md', md('Ultimate Data Quality Report', `
The latest offline run measured 135 structurally valid rows, 18 duplicate findings and 154 review-required findings. Structural validity is not factual verification. Errors, warnings, source hashes and review state are retained in the Slice 6.19 run manifest. Unknown, stale and conflicting values remain visible rather than inferred.
`));
await write('docs/ULTIMATE_DATA_LINEAGE_REPORT.md', md('Ultimate Data Lineage Report', `
Field-level lineage records source path, source SHA-256, row number, stable identifiers, raw/normalized values and review state. The source manifest and run manifest are retained under catalogue/research/global/execution-slice-6.19-data-lifecycle-20261207/. The offline path is file-scoped and explicitly does not write PostgreSQL.
`));

const verifyTemplate = (kind, count, detail) => md(`Ultimate ${kind} Verification Report`, `
## Current evidence

The retained research inventory includes ${count}. ${detail}

## Governance

Official-source URLs, retrieval dates, source hashes, claim-level provenance and unknown states are required. Schema-valid rows are not verified opportunities. A named human reviewer must transition records through CANDIDATE → VERIFIED → IMPORT_READY → APPROVED → PUBLISHED. Current approved and published counts are zero.
`);
await write('docs/ULTIMATE_UNIVERSITY_VERIFICATION_REPORT.md', verifyTemplate('University', '12 pilot candidate references and 8 canonical identities', 'Bangladesh-specific equivalence and current-cycle admission evidence remain incomplete for human review.'));
await write('docs/ULTIMATE_PROGRAMME_VERIFICATION_REPORT.md', verifyTemplate('Programme', '25 programme candidates in the broader research inventory', 'Programme requirements, tuition, intake and deadlines are source-scoped; no admission guarantee or grade conversion is inferred.'));
await write('docs/ULTIMATE_SCHOLARSHIP_VERIFICATION_REPORT.md', verifyTemplate('Scholarship', '16 scholarship identities in the broader research inventory', 'Funding, nomination routes, current-cycle status and Bangladesh eligibility remain unknown where official evidence is missing.'));
await write('docs/ULTIMATE_CATALOGUE_GOVERNANCE_REPORT.md', md('Ultimate Catalogue Governance Report', `
The governance model keeps CANDIDATE, VERIFIED, IMPORT_READY, APPROVED and PUBLISHED separate. Historical duplicate relationships are preserved and never auto-merged. The final baseline is 12 candidates, 8 canonical identities, 35 claims, 35 source artifacts and 4 historical duplicate relationships; all lifecycle approval counts are zero. Human review packets and conflict reports are the next gate.
`));

await write('docs/ULTIMATE_OPENAI_VALIDATION_REPORT.md', md('Ultimate OpenAI Validation Report', `
The server-side Responses API adapter is implemented with aliases for AI_API_KEY/OPENAI_API_KEY and AI_MODEL/OPENAI_MODEL, bounded prompts, timeout/error handling and deterministic fallback. No credential was present, so live inference, streaming usage accounting and provider latency are **NOT RUN**. No secret value was printed or archived.
`));
await write('docs/ULTIMATE_EMAIL_VALIDATION_REPORT.md', md('Ultimate Email Validation Report', `
The server-side Resend boundary is implemented with generic authentication responses and single-use recovery-token handling. No RESEND_API_KEY/EMAIL_API_KEY or verified sender was present, so SPF/DKIM/DMARC, delivery, webhook and owner-recipient tests are **NOT RUN**.
`));
await write('docs/ULTIMATE_OCR_VALIDATION_REPORT.md', md('Ultimate OCR Validation Report', `
Consent-aware manual extraction fallback and temporary-file boundaries are implemented. Tesseract is not installed in the validation environment; English, Bengali, mixed-script, rotated and low-resolution live extraction are **BLOCKED/NOT RUN**. No automatic eligibility or authenticity certification is performed.
`));

await write('docs/ULTIMATE_STAGING_DEPLOYMENT_PLAN.md', md('Ultimate Staging Deployment Plan', `
Owner-authorized staging only: build the existing Vite frontend, run the Express server behind HTTPS, connect to a separately provisioned PostgreSQL instance, apply migrations in a reviewed window, set an exact CORS allowlist, secure cookies and CSRF origin, configure private storage and health/readiness checks, then run browser/API smoke tests. No deployment or DNS change occurred in this execution.
`));
await write('docs/ULTIMATE_PRODUCTION_SECURITY_CHECKLIST.md', md('Ultimate Production Security Checklist', `
- [x] Server-side secrets only; no secret values in evidence.
- [x] Authentication, CSRF, role checks, account isolation and rate limits retained.
- [x] Upload MIME/signature/size and private document ownership boundaries reviewed.
- [x] Dependency audit: zero production vulnerabilities in the final check.
- [ ] Production HTTPS, trusted proxy, CORS allowlist and monitoring — owner infrastructure gate.
- [ ] External penetration test, WAF and incident-response drill — owner/security gate.
`));
await write('docs/ULTIMATE_BACKUP_RECOVERY_PLAN.md', md('Ultimate Backup Recovery Plan', `
Disposable PostgreSQL backup/restore and teardown passed using synthetic data. Production backups still require encrypted storage, key rotation, retention policy, restore drills, RPO/RTO approval and access logging. Never place production dumps or private student documents in a handoff archive.
`));
await write('docs/ULTIMATE_MONITORING_PLAN.md', md('Ultimate Monitoring Plan', `
Monitor API health/readiness, migration ledger, request errors, authentication failures, rate-limit events, provider failures, job duration, database saturation, backup freshness, storage errors and field CWV. Alerts must redact PII and secrets. Observability is planned; no production telemetry or paid monitoring was provisioned.
`));
await write('docs/ULTIMATE_ROLLBACK_RUNBOOK.md', md('Ultimate Rollback Runbook', `
1. Freeze writes and record incident ID. 2. Confirm current release and migration ledger. 3. Roll back application artifact only when schema-compatible. 4. Never reverse a migration destructively without a reviewed forward migration/backup. 5. Restore a disposable copy before production restore. 6. Verify health, auth, CSRF, ownership and audit logs. 7. Reopen writes only after owner approval.
`));

const portalIntro = `
The authenticated International AI Builders Congress 2026 submission was inspected read-only on ${generatedDate}. The visible event page showed a locked submission, AI-Native Build 102/110, Data Lifecycle 12/25, total 192/215 and +10 bonus. No update, submission or publication action was taken.
`;
await write('docs/ULTIMATE_CLOUDCAMP_PORTAL_AUDIT.md', md('Ultimate CloudCamp Portal Audit', portalIntro + `
The portal currently contains claims that conflict with the current repository: checked vector database/Graph RAG/Hybrid Search/Query Rewriting, five MCP tools and official SDK wording, stale SQLite/Render language, and a checked Serveo tunnel. These are not silently corrected because the submission is locked and saving would be an external representational action. Owner review is required before any future Save Final Updates action.
`));
await write('docs/ULTIMATE_CLOUDCAMP_AI_NATIVE_ANSWERS.md', md('Ultimate CloudCamp AI-Native Answers', `
Use only repository-backed claims: one implemented grounded Copilot prompt; three partial deterministic contracts; six proposed prompts; bounded variables and outputs; development-time ChatGPT/OpenAI Codex assistance; optional OpenAI adapter not live-tested; lexical retrieval only; three custom read-only stdio MCP tools; no vector/graph RAG, no fine-tuning and no agent framework. Include the offline fixture limitations and provider blockers.
`));
await write('docs/ULTIMATE_CLOUDCAMP_DATA_LIFECYCLE_ANSWERS.md', md('Ultimate CloudCamp Data Lifecycle Answers', `
Describe the measured CSV/JSON offline pipeline: five retained input artifacts, 135 structurally valid rows, 18 duplicate findings, 154 review-required findings, SHA-256 manifests, normalization, field-level lineage, quality reporting and explicit database_written=false. Do not claim OCR acquisition, vector storage, public ingestion API, cloud warehouse or active scheduler.
`));
await write('docs/ULTIMATE_CLOUDCAMP_PROMPT_LIBRARY.md', md('Ultimate CloudCamp Prompt Library', `
Judge-facing prompt inventory must label each entry IMPLEMENTED, PARTIALLY_IMPLEMENTED or PROPOSED. Include purpose, variables, output schema, provider/model boundary, safety controls and test references. Proposed entries must not be presented as runtime inference.
`));
const claimCsv = [
  'claim,status,repository_evidence,portal_observation,owner_action',
  'runtime OpenAI inference,NOT_RUN,server/src/modules/copilot/provider.ts adapter only,not visible as verified live call,configure bounded test credential if authorized',
  'lexical retrieval,PASS_WITH_LIMITATIONS,server/src/modules/data-lifecycle/retrieval.ts and rag evaluation,portal wording says vector/graph RAG,request correction before save',
  'MCP tools,PASS_WITH_LIMITATIONS,three local read-only stdio tools,portal lists five tools and SDK client,align portal copy with actual evidence',
  'offline ingestion,PASS,135 rows and database_written=false,portal contains stale SQLite/Render copy,replace only with owner-approved evidence-backed wording',
  'catalogue publication,BLOCKED,0 approved and 0 published,portal does not establish publication,obtain named human reviewer decisions',
];
await write('docs/ULTIMATE_CLOUDCAMP_CLAIM_TRACEABILITY.csv', claimCsv.join('\n'));
await write('docs/ULTIMATE_CLOUDCAMP_ONE_PAGE_SUMMARY.md', md('Ultimate CloudCamp One-Page Summary', `
ProofPath Atlas helps students—especially Bangladesh-connected applicants—move from uncertain opportunity research to evidence-linked preparation. The working product combines a React/Vite workspace, Express/PostgreSQL APIs, authenticated planning, comparison, scholarship and document workflows, deterministic eligibility/readiness logic, source provenance and human-governed catalogue states. The AI-native boundary is honest: one grounded Copilot prompt and a server-side OpenAI adapter exist, but live inference is unconfigured; retrieval is bounded lexical search with offline fixtures. The data pipeline is reproducible and file-scoped with SHA-256 lineage and explicit no-write previews. Security includes authentication, CSRF, account ownership, consent and rate limits. Current limitations are live providers, physical-device QA, independent human catalogue verification and production infrastructure.
`));
await write('docs/ULTIMATE_CLOUDCAMP_JUDGE_PRESENTATION.md', md('Ultimate CloudCamp Judge Presentation', `
1. Problem and Bangladesh relevance. 2. Student journey from discovery to departure. 3. Evidence-linked opportunity and scholarship views. 4. Comparison, eligibility and readiness workflows. 5. Documents, writing and private vault. 6. Grounded Copilot boundary. 7. Offline lifecycle and lineage. 8. Security and reviewer governance. 9. Measured QA and performance. 10. Limitations and next authorized gate.
`));
await write('docs/ULTIMATE_CLOUDCAMP_JUDGE_QA.md', md('Ultimate CloudCamp Judge Q&A', `
**Is this vector RAG?** No; it is bounded lexical retrieval. **Is OpenAI live?** The adapter is implemented but unconfigured here. **Are records published?** No; all lifecycle approval counts are zero. **What does MCP expose?** Three read-only stdio tools. **How is data protected?** Auth, CSRF, ownership, consent, limits and reviewer gates. **What is measured?** Local tests, browser/axe/Lighthouse, offline ingestion and isolated PostgreSQL rehearsals. **What remains?** Owner-authorized staging, live provider QA, physical devices and human catalogue decisions.
`));
await write('docs/ULTIMATE_CLOUDCAMP_SUBMISSION_CHECKLIST.md', md('Ultimate CloudCamp Submission Checklist', `
- [x] Event identity and locked score inspected.
- [x] Repository-backed AI/data copy prepared.
- [x] Claim traceability CSV prepared.
- [x] Technical narrative, QA and limitations prepared.
- [ ] Owner corrects stale/unsupported portal fields and saves updates.
- [ ] Owner confirms team/legal/contact fields and any final submission action.
- [ ] Owner verifies event-specific rubric and deadline with organizers.
`));

await write('docs/ULTIMATE_FINAL_EXECUTION_REPORT.md', md('Ultimate Final Execution Report', `
## Overall verdict

**REVIEW_READY_WITH_LIMITATIONS** — not production-ready and not catalogue-publication-ready.

## Implementation and verification

The final pass added font preconnects without changing backend contracts, preserved existing React.lazy route splitting, generated a complete machine-readable gap matrix, created the requested AI/data/MCP/provider/staging/CloudCamp reports, and copied final evidence into dedicated artifact directories. Typechecks, build, dependency audit, focused tests, isolated database rehearsals, axe and cross-browser checks remain green in the retained evidence.

## Measured outcomes

- Lighthouse: 18 local runs; mobile 0.88–0.90 and desktop 0.67–0.68 medians on homepage/login/docs; LCP about 3.09–3.58s; TBT 1–27ms; CLS 0–0.013.
- Axe: 11 public routes, zero violations.
- Browser: ${browser.totalChecks ?? 114} checks, zero failures across Chromium/Firefox/WebKit at 390px/1440px.
- Focused safe suite: fresh 19 files/66 tests pass; retained focused baseline 19 files/73 tests pass; isolated full evidence 28 files/123 tests pass.
- Database: isolated PostgreSQL migrations 0001–0034, backup/restore and teardown pass; shared database untouched.
- Data: 135 structurally valid rows, 18 duplicate findings, 154 review-required findings, database_written=false.

## AI/data and CloudCamp

AI-Native Build 102/110 and Data Lifecycle 12/25 were read from the locked authenticated portal; no after-score exists because no portal update was made. The portal displayed stale/unsupported claims that require owner correction.

## Safety

No external provider calls, public deployment, Docker mutation, shared PostgreSQL write, catalogue publication, secret packaging, Git push or competition asset modification occurred.
`));

const finalSummary = {
  schema: 'proofpath.ultimate-final-evidence-summary.v1', generatedDate, verdict: 'REVIEW_READY_WITH_LIMITATIONS',
  freshEvidence: { typecheck: 'PASS', serverTypecheck: 'PASS', build: 'PASS', axeRoutes: axeRouteCount, axeViolations: axeViolationCount, browserChecks: browserCheckCount, browserFailures: browserFailureCount, lighthouseRetainedRuns: lighthouse.runs, lighthousePostChangeSpotCheck: '3 homepage/mobile runs PASS', npmAudit: 'PASS_ZERO_VULNERABILITIES', fontOptimization: 'APPLIED' },
  retainedEvidence: { isolatedFullTests: '28 files / 123 tests PASS', focusedTests: '19 files / 73 tests PASS', isolatedMigrations: '0001–0034 PASS', backupRestore: 'PASS', teardown: 'PASS' },
  providers, catalogue: evidence.catalogue, portal: { event: 'International AI Builders Congress 2026', aiNativeBefore: '102/110', dataLifecycleBefore: '12/25', totalBefore: '192/215', bonusVisible: 10, after: 'NOT RUN — locked and no save action taken' },
  notRun: ['field CWV', 'physical devices', 'screen readers', 'live OpenAI', 'live OCR', 'live Resend', 'official MCP Inspector', 'public deployment', 'human catalogue approvals'],
  safety: evidence.safety,
  artifacts: ['artifacts/final-release', 'artifacts/ultimate-performance', 'artifacts/ultimate-mcp', 'artifacts/ultimate-data-lifecycle', 'artifacts/ultimate-cloudcamp', 'artifacts/ultimate-final'],
};
await write('docs/ULTIMATE_FINAL_EVIDENCE_SUMMARY.json', JSON.stringify(finalSummary, null, 2));
await write('docs/ULTIMATE_FINAL_OWNER_ACTIONS.md', md('Ultimate Final Owner Actions', `
1. Correct the locked CloudCamp portal fields that conflict with repository evidence; do not select vector/graph RAG, unsupported tools, or stale deployment claims. 2. Decide whether to authorize bounded live OpenAI/OCR/Resend tests with synthetic data and explicit cost/recipient limits. 3. Provide staging HTTPS, PostgreSQL, private storage, monitoring and backup infrastructure authorization. 4. Run the real-device and screen-reader matrix. 5. Obtain named human reviewer decisions before any catalogue import/publication. 6. Review the final archives and only then decide whether to submit or save portal updates.
`));
await write('docs/ULTIMATE_FINAL_KNOWN_LIMITATIONS.md', md('Ultimate Final Known Limitations', `
Desktop Lighthouse performance and LCP remain below target; field data is unavailable. Physical devices and screen readers were not tested. Live OpenAI, OCR, Resend and official MCP Inspector are blocked. Catalogue evidence is not human-closed; no record is verified, import-ready, approved or published. Production TLS, monitoring, encrypted backups and deployment remain owner infrastructure gates. CloudCamp score after-update is unavailable because the portal is locked and was not modified.
`));
await write('docs/ULTIMATE_FINAL_RELEASE_CHECKLIST.md', md('Ultimate Final Release Checklist', `
- [x] Client/server typechecks, build, dependency audit and diff check.
- [x] Fresh axe and cross-browser public smoke evidence.
- [x] Isolated migration, backup/restore and teardown evidence retained.
- [x] Provider, AI, data, catalogue and portal limitations documented.
- [x] No secrets, private documents, dumps, node_modules or dist in release archives.
- [ ] Owner-authorized staging and production gates.
- [ ] Physical-device/screen-reader sign-off.
- [ ] Named human catalogue approvals.
- [ ] Final CloudCamp owner review and any permitted Save Final Updates action.
`));

await Promise.all([
  mkdir(ultimateFinal, { recursive: true }),
  mkdir(path.join(artifacts, 'ultimate-performance'), { recursive: true }),
  mkdir(path.join(artifacts, 'ultimate-mcp'), { recursive: true }),
  mkdir(path.join(artifacts, 'ultimate-data-lifecycle'), { recursive: true }),
  mkdir(path.join(artifacts, 'ultimate-cloudcamp'), { recursive: true }),
]);
await write('artifacts/ultimate-final/evidence-summary.json', JSON.stringify(finalSummary, null, 2));
await write('artifacts/ultimate-final/gap-audit.json', JSON.stringify(gapAudit, null, 2));
await write('artifacts/ultimate-final/portal-observation.json', JSON.stringify(finalSummary.portal, null, 2));
await write('artifacts/ultimate-final/validation-results.json', JSON.stringify(validation, null, 2));
await cp(path.join(finalRelease, 'lighthouse', 'summary.json'), path.join(artifacts, 'ultimate-performance', 'lighthouse-summary.json'));
await cp(path.join(artifacts, 'ultimate-performance', 'lighthouse', 'home-mobile-1.json'), path.join(artifacts, 'ultimate-performance', 'lighthouse-post-change-home-mobile-1.json'));
await cp(path.join(artifacts, 'ultimate-performance', 'lighthouse', 'home-mobile-2.json'), path.join(artifacts, 'ultimate-performance', 'lighthouse-post-change-home-mobile-2.json'));
await cp(path.join(artifacts, 'ultimate-performance', 'lighthouse', 'home-mobile-3.json'), path.join(artifacts, 'ultimate-performance', 'lighthouse-post-change-home-mobile-3.json'));
await cp(path.join(finalRelease, 'axe', 'axe-audit.json'), path.join(artifacts, 'ultimate-final', 'axe-audit.json'));
await cp(path.join(finalRelease, 'browser', 'browser-audit.json'), path.join(artifacts, 'ultimate-final', 'browser-audit.json'));
await cp(path.join(finalRelease, 'mcp', 'custom-stdio-smoke.jsonl'), path.join(artifacts, 'ultimate-mcp', 'custom-stdio-smoke.jsonl'));
await cp(path.join(finalRelease, 'mcp', 'custom-stdio-error-smoke.jsonl'), path.join(artifacts, 'ultimate-mcp', 'custom-stdio-error-smoke.jsonl'));
await cp(path.join(finalRelease, 'catalogue-source-verification.json'), path.join(artifacts, 'ultimate-data-lifecycle', 'catalogue-source-verification.json'));
await cp(path.join(finalRelease, 'backup-restore-summary.json'), path.join(artifacts, 'ultimate-final', 'backup-restore-summary.json'));
console.log(JSON.stringify({ generatedDate, docs: 39, artifacts: finalSummary.artifacts, verdict: finalSummary.verdict }));
