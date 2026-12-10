import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { runIngestion, DEFAULT_INPUTS } from '../server/src/modules/data-lifecycle/pipeline.ts';

const root = process.cwd();
const runStamp = new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-');
const outputRelative = `catalogue/research/global/execution-slice-v21-data-lifecycle-${runStamp}`;
const outputDir = path.join(root, outputRelative);
await mkdir(outputDir, { recursive: true });
const result = await runIngestion(root, DEFAULT_INPUTS);
const outputs = {
  'run_manifest.json': result.run,
  'parsed_rows.json': result.parsed,
  'normalized_rows.json': result.normalized,
  'quality_findings.json': result.findings.concat(result.duplicates),
  'lineage.json': result.lineage,
  'offline_import_preview.json': { database_written: false, import_performed: false, publication_performed: false, valid_rows: result.run.metrics.validRowCount, invalid_rows: result.run.metrics.invalidRowCount, duplicate_candidates: result.run.metrics.duplicateFindingCount, review_required: result.run.metrics.reviewRequiredCount },
};
for (const [name, value] of Object.entries(outputs)) await writeFile(path.join(outputDir, name), `${JSON.stringify(value, null, 2)}\n`);
result.run.outputs = Object.keys(outputs).map(name => path.join(outputRelative, name));
await writeFile(path.join(outputDir, 'run_manifest.json'), `${JSON.stringify(result.run, null, 2)}\n`);
const m = result.run.metrics;
const report = `# V21 Offline Research Ingestion\n\nGenerated: ${result.run.finishedAt}\n\n**Review-only; no database writes, imports or publication.**\n\nInputs are the surviving V19 preview, cumulative evidence and source handoff CSVs, historical Slice 6.3 evidence matrix, and Phase 2G tranche CSV. The unavailable original 71-candidate ZIP is not reconstructed or represented as recovered by this run.\n\nMetrics: ${m.inputArtifactCount} inputs, ${m.parsedRowCount} rows parsed, ${m.normalizedRowCount} normalized, ${m.validRowCount} valid, ${m.invalidRowCount} invalid, ${m.duplicateFindingCount} duplicate findings, ${m.reviewRequiredCount} review-required findings, ${result.lineage.length} lineage rows.\n\nRun artifacts: ${outputRelative}/\n`;
await writeFile(path.join(root, 'docs/V21_DATA_INGESTION_REPORT.md'), report);
console.log(JSON.stringify({ outputDir, runId: result.run.runId, metrics: result.run.metrics, lineageRows: result.lineage.length, database_written: false }));
