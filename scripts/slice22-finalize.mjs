import { readFile, writeFile } from 'node:fs/promises';
const run = JSON.parse(await readFile('catalogue/research/global/execution-slice-6.19-data-lifecycle-20261207/run_manifest.json', 'utf8'));
const rag = JSON.parse(await readFile('catalogue/research/global/execution-slice-6.20-rag-evaluation-20261207/retrieval_methodology_results.json', 'utf8'));
const summary = {
  schema: 'proofpath.cloudcamp.slice6.23-summary.v1', generatedAt: new Date().toISOString(), verdict: 'COMPETITION_READY_WITH_LIMITATIONS',
  pass: ['data_remediation', 'separated_retrieval_methodology', 'heldout_evaluation_fixture', 'deterministic_mcp_eligibility', 'mcp_protocol_negative_tests', 'portal_copy', 'focused_tests', 'build', 'archive_integrity', 'loopback_http_routes', 'visual_responsive_browser_matrix'],
  fail: [], blocked: ['official_mcp_sdk_interoperability', 'production_integrated_provider_evaluation', 'semantic_citation_support', 'independent_large_scale_heldout_benchmark'],
  notRun: ['mcp_inspector', 'shared_database_write_or_migration', 'catalogue_approval_import_publication', 'deployment', 'live_provider_calls', 'url_availability', 'sha256_byte_recomputation'],
  database_written: false, import_performed: false, publication_performed: false,
  browser: { routesChecked: ['/docs', '/docs/prompts', '/docs/data', '/docs/ai', '/docs/mcp', '/dev-preview/completion', '/app', '/app/universities', '/app/scholarships', '/app/applications', '/app/cv-studio'], widths: [360, 390, 768, 1024, 1280, 1440], zeroHorizontalOverflow: true, consoleErrorsWarnings: 0, screenshots: ['docs-mobile', 'docs-desktop', 'app-mobile', 'app-desktop'] },
  data: { baseline: { parsedRowCount: 134, errorCount: 87, sourceHashCount: 4 }, improved: run.metrics, runId: run.runId, findingCodes: { HUMAN_REVIEW_REQUIRED: 48, GENERATED_RECORD_KEY: 88, DUPLICATE_STABLE_ID: 18 } },
  retrieval: { golden: rag.golden, heldout: rag.heldout, methodology: rag.methodology },
  promptRegistry: { total: 10, runtimeIntegrated: 1, partiallyImplemented: 3, proposed: 6 },
  mcp: { serversImplemented: 1, toolsImplemented: 3, transportsTested: ['stdio'], officialSdkInstalled: false, negativeProtocolTests: true },
  scoreAudit: { conservativeJudgingEstimate: { innovation: 16, technicalExecution: 17, businessGlobalReadiness: 11, impactEthicalAi: 17, scalabilityNrb: 5, presentation: 7 }, scoreIsNotGuaranteed: true },
};
await writeFile('docs/CLOUDCAMP_FINAL_MASTER_SUMMARY.json', `${JSON.stringify(summary, null, 2)}\n`);
await writeFile('catalogue/research/global/execution-slice-6.23-evidence-calibration-20261207/machine_readable_evidence_summary.json', `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary));
