import { readFile, writeFile } from 'node:fs/promises';
const data = JSON.parse(await readFile('catalogue/research/global/execution-slice-6.19-data-lifecycle-20261207/run_manifest.json', 'utf8'));
const retrieval = JSON.parse(await readFile('catalogue/research/global/execution-slice-6.20-rag-evaluation-20261207/retrieval_methodology_results.json', 'utf8'));
const summary = {
  schema: 'proofpath.cloudcamp.final-competition-evidence.v1',
  generatedAt: new Date().toISOString(),
  verdict: 'COMPETITION_READY_WITH_LIMITATIONS',
  baselineScores: { submission: '192/215', preJudgment: '343/425', aiNativeBuild: '102/110', dataLifecycle: '12/25', proof: '23/25', buildProvenance: '15/20', links: '15/17', team: '6/7', source: 'owner_supplied_baseline_not_independently_recomputed' },
  scoreRecoveryEstimate: { conservativeSubmissionOpportunity: '4-12 points', guaranteed: false, primaryAreas: ['data_lifecycle_portal_completion', 'truthful_evidence_links', 'build_reproducibility_copy'] },
  data: { runId: data.runId, inputArtifactCount: data.metrics.inputArtifactCount, parsedRowCount: data.metrics.parsedRowCount, validRowCount: data.metrics.validRowCount, errorCount: data.metrics.errorCount, duplicateFindingCount: data.metrics.duplicateFindingCount, reviewRequiredCount: data.metrics.reviewRequiredCount, sourceHashCount: data.metrics.sourceHashCount, database_written: false, import_performed: false, publication_performed: false, findingCodes: { HUMAN_REVIEW_REQUIRED: 48, GENERATED_RECORD_KEY: 88, DUPLICATE_STABLE_ID: 18 } },
  retrieval: { golden: retrieval.golden.improved, frozenHeldout: retrieval.heldout.improved, developmentCalibration: retrieval.development.improved, minimumEvidenceScore: retrieval.methodology.minimumEvidenceScore, heldoutLabelStatus: 'repository_audited_pending_independent_human_signoff', semanticCitationSupport: 'NOT_RUN' },
  promptRegistry: { total: 10, implemented: 1, partiallyImplemented: 3, proposed: 6 },
  mcp: { serverCount: 1, toolCount: 3, transport: 'stdio', implementation: 'custom_json_rpc', officialSdkInstalled: false, inspectorRun: false },
  browser: { evidenceSource: 'Slice 6.22 retained supported-browser matrix', widths: [360, 390, 768, 1024, 1280, 1440], zeroHorizontalOverflow: true, consoleErrorsWarnings: 0 },
  notRun: ['shared_database_writes_or_migrations', 'catalogue_approval_import_publication', 'live_ai_ocr_email', 'public_deployment', 'official_mcp_sdk_inspector', 'independent_human_label_signoff', 'semantic_citation_support'],
};
await writeFile('docs/FINAL_MASTER_EVIDENCE_SUMMARY.json', `${JSON.stringify(summary, null, 2)}\n`);
await writeFile('catalogue/research/global/execution-slice-6.23-evidence-calibration-20261207/final_master_evidence_summary.json', `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary));
