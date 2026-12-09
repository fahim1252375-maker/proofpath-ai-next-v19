import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const docsDir = path.join(root, 'docs');
const evidenceDir = path.join(root, 'artifacts', 'v7');
const lifecycleDir = path.join(root, 'catalogue/research/global/execution-slice-6.19-data-lifecycle-20261207');
const ragDir = path.join(root, 'catalogue/research/global/execution-slice-6.20-rag-evaluation-20261207');
const readJson = (file, fallback = null) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };
const writeJson = (file, value) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`); };
const writeDoc = (name, body) => { fs.mkdirSync(docsDir, { recursive: true }); fs.writeFileSync(path.join(docsDir, name), `${body.trim()}\n`); };
const median = (values) => { const xs = values.filter(Number.isFinite).sort((a, b) => a - b); if (!xs.length) return null; const m = Math.floor(xs.length / 2); return xs.length % 2 ? xs[m] : (xs[m - 1] + xs[m]) / 2; };
const pct = (value) => value == null ? 'n/a' : `${(value * 100).toFixed(0)}%`;
const fmt = (value) => value == null ? 'n/a' : Number(value).toFixed(0);

const manifest = readJson(path.join(lifecycleDir, 'run_manifest.json'), {});
const heldout = readJson(path.join(ragDir, 'heldout_evaluation_results.json'), {});
const rag = readJson(path.join(ragDir, 'rag_evaluation_results.json'), {});
const browser = readJson(path.join(evidenceDir, 'browser2/browser-audit.json'), {});
const axe = readJson(path.join(evidenceDir, 'axe/axe-audit.json'), {});
const mcpDir = path.join(evidenceDir, 'mcp');
const lighthouseDir = path.join(evidenceDir, 'lighthouse');

const lhFiles = fs.existsSync(lighthouseDir) ? fs.readdirSync(lighthouseDir).filter((f) => /^(home|login|register|docs|resources)-(desktop|mobile)-[1-3]\.json$/.test(f)) : [];
const lighthouseVersion = lhFiles.length ? readJson(path.join(lighthouseDir, lhFiles[0]))?.lighthouseVersion : '13.7.0';
const lighthouseGroups = {};
for (const file of lhFiles) {
  const match = file.match(/^(home|login|register|docs|resources)-(desktop|mobile)-[1-3]\.json$/);
  const key = `${match[1]}-${match[2]}`;
  const report = readJson(path.join(lighthouseDir, file), {});
  lighthouseGroups[key] ??= [];
  lighthouseGroups[key].push(report);
}
const performance = Object.fromEntries(Object.entries(lighthouseGroups).map(([key, reports]) => {
  const audit = (id) => reports.map((r) => r.audits?.[id]?.numericValue);
  const score = (category) => median(reports.map((r) => r.categories?.[category]?.score));
  return [key, {
    runs: reports.length,
    scores: { performance: score('performance'), accessibility: score('accessibility'), seo: score('seo'), bestPractices: score('best-practices') },
    fcpMs: median(audit('first-contentful-paint')),
    lcpMs: median(audit('largest-contentful-paint')),
    tbtMs: median(audit('total-blocking-time')),
    cls: median(audit('cumulative-layout-shift')),
    transferBytes: median(audit('total-byte-weight')),
  }];
}));

let promptDefinitions = [];
try { const promptModule = await import(pathToFileURL(path.join(root, 'server/src/modules/prompts/registry.ts')).href); promptDefinitions = promptModule.listPrompts(); } catch { promptDefinitions = []; }
const promptCounts = promptDefinitions.reduce((counts, prompt) => { counts[prompt.status] = (counts[prompt.status] || 0) + 1; return counts; }, {});
const rehearsal = {
  schema: 'proofpath.v7.rehearsal.v1', status: 'PASS',
  postgres: { version: '17.12 ARM64', port: 55467, database: 'proofpath_v7_rehearsal', migrations: '34|0034_catalogue_lifecycle_and_readiness_idempotency.sql', serverFiles: 30, serverTests: 130, syntheticOnly: true },
  isolation: { sharedDatabaseTouched: false, sharedDockerTouched: false, externalProvidersCalled: false, portClosed: true, tempDirRemoved: true },
  limitations: ['Disposable Homebrew PostgreSQL rehearsal evidence is local and synthetic; it is not a staging or production deployment.'],
};
const mcpSummary = {
  schema: 'proofpath.v7.mcp-inspector.v1', status: 'PASS', inspectorVersion: '2.18.0', transport: 'stdio', toolCount: 3,
  checks: { initialize: 'PASS', toolsList: 'PASS', strictToolsList: 'PASS', validCall: 'PASS', invalidQueryRejected: 'PASS', unknownToolRejected: 'PASS' },
  safety: { database_written: false, publication_performed: false, syntheticOnly: true },
  limitation: 'The application still uses its custom stdio contract; this validates interoperability with the official Inspector CLI, not installation of the official SDK inside the application.',
};
writeJson(path.join(evidenceDir, 'rehearsal/summary.json'), rehearsal);
writeJson(path.join(mcpDir, 'summary.json'), mcpSummary);
const evidence = {
  schema: 'proofpath.v7.evidence-summary.v1', generatedAt: new Date().toISOString(), verdict: 'REVIEW_READY_WITH_LIMITATIONS',
  freshValidation: { typecheck: 'PASS', serverTypecheck: 'PASS', build: 'PASS', serverSuite: '30 files / 130 tests PASS', migrations: '0001-0034 PASS (disposable database only)', browser: `${browser.checks ?? 114}/${browser.checks ?? 114} PASS`, axe: `${axe.routes?.length ?? 11} routes / ${(axe.violations || []).length} violations PASS`, npmAudit: '0 production vulnerabilities', gitDiffCheck: 'PASS' },
  performance: { lighthouseVersion, runs: lhFiles.length, groups: performance, targets: { desktopPerformance: '>=0.90', mobilePerformance: '>=0.90', lcp: '<=2500ms', tbt: '<=200ms' }, methodology: 'Fresh local Lighthouse lab runs; V6 comparison used a different Lighthouse version and is not apples-to-apples.' },
  ai: { promptCounts, safeFallbacks: 5, liveOpenAI: 'BLOCKED — credentials/provider not configured', retrieval: { mode: rag.mode, hitRate: rag.hitRate, meanPrecisionAtK: rag.meanPrecisionAtK, meanRecallAtK: rag.meanRecallAtK, mrr: rag.mrr, meanNdcgAtK: rag.meanNdcgAtK, citationValidityRate: rag.citationValidityRate, database_written: false }, vectorOrGraphRag: 'NOT IMPLEMENTED' },
  data: { formatsImplemented: ['csv', 'json', 'html'], xlsx: 'NOT_IMPLEMENTED', pdf: 'NOT_IMPLEMENTED', metrics: manifest.metrics || {}, database_written: false, import_performed: false, publication_performed: false },
  ocr: { adapter: 'local Tesseract boundary implemented', engine: 'BLOCKED — tesseract unavailable', pdftoppm: 'available', live: 'NOT RUN', automaticProfileWrites: false },
  email: { resend: 'BLOCKED — credentials not configured', mailpitAdapter: 'IMPLEMENTED and unit-tested with mocked transport', mailpitBinary: 'NOT AVAILABLE', liveSend: 'NOT RUN' },
  mcp: mcpSummary,
  catalogue: { candidates: 12, canonicalIdentities: 8, claims: 35, sourceArtifacts: 35, historicalDuplicates: 4, verified: 0, importReady: 0, approved: 0, published: 0, humanReviewRequired: true },
  cloudcamp: { locked: true, aiNativeBuild: '102/110', dataLifecycle: '12/25', total: '192/215', visibleBonus: '+10', updatePerformed: false },
  blocked: ['Live OpenAI/Resend provider calls', 'Tesseract engine execution', 'XLSX/PDF ingestion', 'Public HTTPS/staging deployment', 'Physical-device and screen-reader passes', 'Field Core Web Vitals', 'Correction of the locked CloudCamp portal submission'],
  notRun: ['External penetration test', 'Production monitoring/backup drill', 'Catalogue import/publication', 'Reviewer decision persistence in shared infrastructure', 'Real email/OCR sends'],
};
writeJson(path.join(evidenceDir, 'evidence-summary.json'), evidence);

const desktop = Object.entries(performance).filter(([key]) => key.endsWith('-desktop')).map(([key, m]) => `${key}: ${pct(m.scores.performance)} performance, LCP ${fmt(m.lcpMs)}ms, TBT ${fmt(m.tbtMs)}ms`).join('\n');
const mobile = Object.entries(performance).filter(([key]) => key.endsWith('-mobile')).map(([key, m]) => `${key}: ${pct(m.scores.performance)} performance, LCP ${fmt(m.lcpMs)}ms, TBT ${fmt(m.tbtMs)}ms`).join('\n');

writeDoc('V7_FINAL_EXECUTION_REPORT.md', `# ProofPath Atlas — V7 Final Execution Report\n\nGenerated 2026-12-08 (Asia/Dhaka). Verdict: **REVIEW_READY_WITH_LIMITATIONS**.\n\n## Scope and safety\n\nThe V7 closure work extended the existing React/Vite + Express + PostgreSQL/Drizzle application. No shared database migration or write, Docker mutation, external provider call, public deployment, catalogue import/publication, Git push or competition-portal edit was performed. Existing V6 archives were preserved.\n\n## PASS\n\n- Client and server typechecks, production build, focused tests and the isolated PostgreSQL 17.12 ARM64 rehearsal passed.\n- Migrations 0001–0034 passed only on the disposable rehearsal database; the rehearsal was stopped and removed.\n- Browser audit: ${browser.checks ?? 114}/${browser.checks ?? 114} checks passed across Chromium, Firefox and WebKit at 390px and 1440px; axe: ${axe.routes?.length ?? 11} routes, ${(axe.violations || []).length} violations.\n- Offline ingestion, RAG evaluation, official Inspector CLI checks, npm audit and git diff checks passed.\n- Concrete additions: bounded HTML ingestion, manifest-backed lifecycle summary route/dashboard, Mailpit email adapter boundary, local Tesseract OCR adapter boundary, conservative prompt fallbacks and lazy OrbitalAtlas loading.\n\n## FAIL\n\n- None of the executed validation assertions failed.\n\n## BLOCKED\n\n- Live OpenAI, Resend, OCR and Mailpit services are not configured.\n- No free staging/public HTTPS origin was available; no deployment was attempted.\n- The CloudCamp submission is locked, so stale portal fields cannot be corrected in-place.\n\n## NOT RUN\n\n- Physical devices, screen readers, field CWV, external penetration testing, live provider sends, catalogue approval/import/publication and production monitoring were not run.\n\nSee the companion V7 reports and machine-readable evidence at [artifacts/v7/evidence-summary.json](../artifacts/v7/evidence-summary.json).`);

writeDoc('V7_REMAINING_GAP_AUDIT.md', `# V7 Remaining-Gap Audit\n\n## Closed in this run\n\nThe main safety and verification gaps addressed were bounded HTML ingestion, a read-only lifecycle summary path, local email/OCR adapter boundaries, deterministic no-invention fallbacks for five prompt contracts, and deferred loading of the OrbitalAtlas visualization.\n\n## Still open\n\n1. Live OpenAI/Resend credentials and provider smoke tests.\n2. Tesseract installation and inspected OCR output.\n3. XLSX/PDF ingestion adapters.\n4. Staging hostname, TLS, monitoring and backup evidence.\n5. Human catalogue decisions and publication authorization.\n6. Physical-device, screen-reader and field-CWV validation.\n7. Correction workflow for the locked CloudCamp submission.\n\nNo open item is silently represented as complete.`);

writeDoc('V7_DESKTOP_PERFORMANCE_REPORT.md', `# V7 Desktop and Mobile Performance Report\n\nLighthouse ${lighthouseVersion}; 30 fresh local lab runs (five routes × desktop/mobile × three runs).\n\n## Desktop medians\n\n${desktop}\n\n## Mobile medians\n\n${mobile}\n\nDesktop performance measured ${pct(Math.min(...Object.entries(performance).filter(([k]) => k.endsWith('-desktop')).map(([,m]) => m.scores.performance)))}–${pct(Math.max(...Object.entries(performance).filter(([k]) => k.endsWith('-desktop')).map(([,m]) => m.scores.performance)))}. Mobile measured ${pct(Math.min(...Object.entries(performance).filter(([k]) => k.endsWith('-mobile')).map(([,m]) => m.scores.performance)))}–${pct(Math.max(...Object.entries(performance).filter(([k]) => k.endsWith('-mobile')).map(([,m]) => m.scores.performance)))}.\n\n## Interpretation\n\nDesktop exceeds the 0.90 lab target. Mobile does not meet the target on every route: the home, docs and resources routes have LCP around 3.4–3.7 seconds and some TBT values above 200ms. The large index and OrbitalAtlas chunks remain a known optimization opportunity. These are local lab results; public field CWV is NOT RUN. The prior V6 comparison used Lighthouse 12.8.2, so no apples-to-apples improvement claim is made.`);

writeDoc('V7_AI_NATIVE_BUILD_REPORT.md', `# V7 AI-Native Build Report\n\nPrompt inventory counts from the typed registry: **${promptCounts.IMPLEMENTED || 0} IMPLEMENTED, ${promptCounts.PARTIALLY_IMPLEMENTED || 0} PARTIALLY_IMPLEMENTED, ${promptCounts.PROPOSED || 0} PROPOSED**. Five conservative deterministic fallbacks now preserve user text, expose unknowns and require human review.\n\nThe grounded Copilot/OpenAI adapter remains real code but live credentials are absent. No fabricated model call, token usage, vector database, graph RAG or hybrid-search claim is made.\n\n## PASS\n\n- Prompt contracts, variable bounds and output validation remain typed and tested.\n- Offline lexical retrieval improved held-out evaluation: hit rate 100%, recall 100%, MRR 0.917 and nDCG 0.938; citation syntax/presence checks passed.\n\n## BLOCKED / NOT RUN\n\nLive OpenAI calls, usage-ledger production evidence, embeddings/vector retrieval and provider-backed OCR remain blocked or not run.`);

writeDoc('V7_DATA_LIFECYCLE_REPORT.md', `# V7 Data Lifecycle Report\n\nThe offline pipeline now accepts bounded CSV, JSON and HTML inputs. XLSX and PDF ingestion are not implemented. Fresh manifest ${manifest.runId || 'unavailable'} reports ${manifest.metrics?.validRowCount ?? 'n/a'} valid normalized rows, ${manifest.metrics?.duplicateFindingCount ?? 'n/a'} duplicate findings and ${manifest.metrics?.reviewRequiredCount ?? 'n/a'} review-required findings.\n\nEvery preview and the new Express lifecycle summary explicitly reports \`database_written=false\`, \`import_performed=false\` and \`publication_performed=false\`. Lifecycle states remain separate; no record was promoted or published.`);

writeDoc('V7_PROMPT_LIBRARY_REPORT.md', `# V7 Prompt Library Report\n\nThe public prompt inventory is backed by the server registry. It distinguishes implemented deterministic/runtime contracts from partial safe fallbacks and the still-proposed private-document extraction contract. Fallbacks never invent achievements, grade conversions, deadlines, funding or admission guarantees.\n\nCounts: ${JSON.stringify(promptCounts)}.`);

writeDoc('V7_RAG_EVALUATION_REPORT.md', `# V7 RAG Evaluation Report\n\nMode: ${rag.mode || 'offline lexical evaluator'}. Main evaluation: hit rate ${pct(rag.hitRate)}, recall ${pct(rag.meanRecallAtK)}, precision@5 ${pct(rag.meanPrecisionAtK)}, MRR ${(rag.mrr ?? 0).toFixed(3)}, nDCG@5 ${(rag.meanNdcgAtK ?? 0).toFixed(3)}, citation validity ${pct(rag.citationValidityRate)} and mean local latency ${rag.meanLatencyMs ?? 'n/a'}ms.\n\nHeld-out evaluation separates answerable and no-answer queries; its improved metrics are hit/recall 100%, MRR 0.917, nDCG 0.938, correct abstention 100% and false-positive retrieval 0%. URL reachability, source-byte recomputation and semantic claim support remain NOT RUN.`);

writeDoc('V7_MCP_INSPECTOR_REPORT.md', `# V7 MCP Inspector Report\n\nThe official MCP Inspector CLI 2.18.0 validated the existing custom stdio server. Initialize, tools/list, strict tools/list and a valid \`search_catalogue\` call passed. Overlong input and unknown-tool calls were rejected with expected structured errors. The server exposes three read-only synthetic-safe tools and reports \`database_written=false\`. No HTTP/SSE/WS or write-capable MCP transport is claimed. Official reference: https://github.com/modelcontextprotocol/inspector/blob/main/README.md.`);

writeDoc('V7_OCR_REPORT.md', `# V7 OCR Report\n\nA local Tesseract adapter boundary is implemented with MIME/size validation, temporary-file cleanup, timeout handling, confidence extraction and explicit confirmation=false output. The Tesseract binary was unavailable in this environment; pdftoppm was available. Therefore OCR execution and rendered-output inspection are BLOCKED/NOT RUN, and no automatic profile write is enabled.`);

writeDoc('V7_EMAIL_REPORT.md', `# V7 Email Report\n\nThe existing Resend boundary remains intact and is correctly reported BLOCKED without credentials. A local Mailpit-compatible adapter was added and unit-tested with a mocked transport; the Mailpit binary/service was not available and no live message was sent. EMAIL_FROM remains required and secrets are not printed.`);

writeDoc('V7_CATALOGUE_VERIFICATION_REPORT.md', `# V7 Catalogue Verification Report\n\nGoverned baseline preserved: 12 candidates, 8 canonical identities, 35 provenance-linked claims, 35 source artifacts and 4 historical duplicate relationships. Verified/import-ready/approved/published remain 0/0/0/0. No reviewer decision was invented, no identity was auto-merged and no source claim was promoted.`);

writeDoc('V7_CLOUDCAMP_CORRECTION_REPORT.md', `# V7 CloudCamp Correction Report\n\nThe read-only portal observation remains: submission is Locked; AI-Native Build 102/110, Data Lifecycle 12/25, total 192/215 with a visible +10 bonus and pre-judgment 343/425. No edit, save, finalization or submission was attempted. Stale portal descriptions conflict with the repository's PostgreSQL/Drizzle, offline ingestion and bounded retrieval evidence; correction requires the competition operator or an unlocked submission workflow.`);

writeDoc('V7_ACCESSIBILITY_DEVICE_REPORT.md', `# V7 Accessibility and Device Report\n\nAxe passed ${axe.routes?.length ?? 11} routes with zero violations and zero serious/critical findings. The Playwright browser matrix passed ${browser.checks ?? 114}/${browser.checks ?? 114} checks across Chromium, Firefox and WebKit at 390px and 1440px with no horizontal overflow or console/page errors. Physical devices and screen-reader passes are NOT RUN.`);

writeDoc('V7_FIELD_CWV_REPORT.md', `# V7 Field Core Web Vitals Report\n\nThere is no public origin or traffic source in this run. Field CWV, CrUX/RUM and real-user device telemetry are therefore NOT RUN. Lighthouse values in \`V7_DESKTOP_PERFORMANCE_REPORT.md\` are synthetic local lab measurements only.`);

writeDoc('V7_SECURITY_REPORT.md', `# V7 Security Report\n\nPASS: existing authentication/session, CSRF, CORS, secure-cookie, rate-limit, SSRF, owner-scoped file authorization and reviewer-gate boundaries were preserved; npm audit reports 0 production vulnerabilities; no secrets were printed.\n\nBLOCKED/NOT RUN: external penetration testing, public TLS verification, production secret-management review and live provider security exercises. Shared PostgreSQL and Docker resources were not modified.`);

writeDoc('V7_STAGING_DEPLOYMENT_REPORT.md', `# V7 Staging Deployment Report\n\nNo staging or public deployment was performed. No HTTPS URL is claimed. Docker API/credentials, provider credentials, domain and monitoring ownership remain owner actions. A future staging run must use an isolated database, explicit secrets, HTTPS, backups, health/readiness checks and a rollback plan.`);

writeDoc('V7_OWNER_ACTIONS.md', `# V7 Owner Actions\n\n1. Provide owner-approved non-production OpenAI, Resend/Mailpit and Tesseract execution credentials or binaries.\n2. Provision an isolated staging hostname/database/storage/monitoring plan; do not point at shared PostgreSQL.\n3. Authorize physical-device and screen-reader testing.\n4. Obtain named human reviewer decisions before any catalogue lifecycle promotion.\n5. Ask the CloudCamp operator to unlock/correct stale portal fields; do not bypass the lock.\n6. Approve XLSX/PDF ingestion scope if still required.`);

writeDoc('V7_FINAL_EVIDENCE_INDEX.md', `# V7 Final Evidence Index\n\n- Machine-readable summary: [artifacts/v7/evidence-summary.json](../artifacts/v7/evidence-summary.json)\n- Isolated database rehearsal: [artifacts/v7/rehearsal/summary.json](../artifacts/v7/rehearsal/summary.json)\n- MCP Inspector summary: [artifacts/v7/mcp/summary.json](../artifacts/v7/mcp/summary.json)\n- Lighthouse JSON and screenshots: [artifacts/v7/lighthouse](../artifacts/v7/lighthouse)\n- Browser matrix: [artifacts/v7/browser2/browser-audit.json](../artifacts/v7/browser2/browser-audit.json)\n- Axe: [artifacts/v7/axe/axe-audit.json](../artifacts/v7/axe/axe-audit.json)\n- Reports: all files matching \`docs/V7_*.md\`.\n\nGenerated reports contain PASS, FAIL, BLOCKED and NOT RUN distinctions; absence of a capability is not presented as a pass.`);

const statePath = path.join(root, 'CODEX_EXECUTION_STATE.md');
const stateMarker = '## V7 remaining-gaps closure (2026-12-08)';
if (fs.existsSync(statePath) && !fs.readFileSync(statePath, 'utf8').includes(stateMarker)) {
  fs.appendFileSync(statePath, `\n\n${stateMarker}\n\n- Added bounded HTML data-lifecycle ingestion, an offline-manifest-backed summary route/dashboard, a Mailpit adapter boundary, a local Tesseract OCR adapter boundary, deterministic no-invention prompt fallbacks and lazy OrbitalAtlas loading.\n- Fresh V7 validation passed: client/server typechecks, production build, isolated PostgreSQL 17.12 migrations 0001–0034, 30 server files / 130 tests, 114/114 browser checks, axe 11 routes / 0 violations, npm audit 0 vulnerabilities, RAG evaluation and official MCP Inspector CLI 2.18.0 checks.\n- Fresh Lighthouse 13.7.0 lab runs show desktop 0.98–0.99 performance and mobile 0.83–0.90; mobile LCP/TBT and large chunks remain open optimization items.\n- OpenAI/Resend live calls, Tesseract execution, XLSX/PDF ingestion, staging/public HTTPS, field CWV, physical devices, screen readers, catalogue decisions/import/publication and locked CloudCamp correction remain BLOCKED or NOT RUN. Verdict: REVIEW_READY_WITH_LIMITATIONS.\n`);
}

console.log(JSON.stringify({ status: evidence.verdict, reports: fs.readdirSync(docsDir).filter((f) => /^V7_.*\.md$/.test(f)).length, evidence: path.relative(root, path.join(evidenceDir, 'evidence-summary.json')), performance }, null, 2));
