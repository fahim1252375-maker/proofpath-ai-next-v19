import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { parseCsv } from '../server/src/modules/data-lifecycle/pipeline.ts';
import { evaluateSeparatedRetrieval, retrieveLexical, retrieveLexicalBaseline } from '../server/src/modules/data-lifecycle/retrieval.ts';

const root = process.cwd();
const source = 'catalogue/research/global/execution-slice-6.2-catalogue-governance-20261207/catalogue_research.csv';
const evaluationDir = 'catalogue/research/global/execution-slice-6.20-rag-evaluation-20261207';
const goldenPath = `${evaluationDir}/golden_queries.json`;
const heldoutPath = `${evaluationDir}/heldout_queries.json`;
const developmentPath = 'catalogue/research/global/execution-slice-6.23-evidence-calibration-20261207/development_calibration_queries.json';
const requiredInputs = [source, goldenPath, heldoutPath, developmentPath];
const missingInputs = (await Promise.all(requiredInputs.map(async file => {
  try { await access(path.join(root, file)); return null; } catch { return file; }
}))).filter(Boolean);
if (missingInputs.length) {
  const previewPath = path.join(root, 'research-preview/candidate_ingestion_preview.json');
  const previewBytes = await readFile(previewPath);
  const preview = JSON.parse(previewBytes.toString('utf8'));
  const runStamp = new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-');
  const outputRelative = `catalogue/research/global/execution-slice-v21-rag-evaluation-${runStamp}`;
  const outputDir = path.join(root, outputRelative);
  await mkdir(outputDir);
  const status = {
    schema: 'proofpath.rag.evaluation-status.v1',
    status: 'BLOCKED_MISSING_RETRIEVAL_DATASET_OR_LABELS',
    generatedAt: new Date().toISOString(),
    candidatePreview: 'research-preview/candidate_ingestion_preview.json',
    candidatePreviewSha256: createHash('sha256').update(previewBytes).digest('hex'),
    candidateCount: preview.recordCounts?.total ?? preview.records?.length ?? 0,
    missingInputs,
    reason: 'The original Slice 6.2 catalogue CSV and versioned golden, held-out, and development query labels are absent. Candidate records are review-only and cannot substitute for evaluation labels.',
    scores: null,
    database_written: false,
    import_performed: false,
    publication_performed: false,
  };
  await writeFile(path.join(outputDir, 'evaluation_status.json'), `${JSON.stringify(status, null, 2)}\n`);
  await writeFile(path.join(root, 'docs/V21_RAG_EVALUATION_REPORT.md'), `# V21 Retrieval Evaluation Status\n\n**BLOCKED — evaluation labels and the original retrieval CSV are unavailable.**\n\nThe surviving review-only preview contains ${status.candidateCount} candidate records (${status.candidatePreviewSha256}). It is not used to create evaluation labels or claim retrieval accuracy. The original Slice 6.2 CSV, golden query set, held-out query set, and development calibration set are missing.\n\nNo query scores were generated, no database was written, and no records were imported or published. Status artifact: \`${outputRelative}/evaluation_status.json\`.\n`);
  console.log(JSON.stringify(status));
  process.exit(0);
}
const records = parseCsv(await readFile(path.join(root, source), 'utf8'));
const golden = JSON.parse(await readFile(path.join(root, goldenPath), 'utf8'));
const heldout = JSON.parse(await readFile(path.join(root, heldoutPath), 'utf8'));
const development = JSON.parse(await readFile(path.join(root, developmentPath), 'utf8'));
const evaluatePair = queries => ({
  baseline: evaluateSeparatedRetrieval(records, queries, retrieveLexicalBaseline, { limit: 5 }),
  improved: evaluateSeparatedRetrieval(records, queries, retrieveLexical, { limit: 5 }),
});
const goldenResults = evaluatePair(golden.queries);
const heldoutResults = evaluatePair(heldout.queries);
const developmentResults = evaluatePair(development.queries);
const output = {
  schema: 'proofpath.rag.methodology-results.v1', generatedAt: new Date().toISOString(), source, goldenPath, heldoutPath, developmentPath,
  methodology: { answerableAndNoAnswerSeparated: true, k: 5, precisionDefinition: 'relevant returned records divided by k=5, averaged over answerable queries', noAnswerDefinition: 'empty expectedRecordIds are explicit abstention labels; returned results count as false positives and unsupported-result events', baselineComparable: true, heldoutLabelPolicy: heldout.labelPolicy, minimumEvidenceScore: 10, developmentPurpose: development.purpose },
  golden: goldenResults, heldout: heldoutResults, development: developmentResults, database_written: false, import_performed: false, publication_performed: false,
};
await writeFile(path.join(root, `${evaluationDir}/retrieval_methodology_results.json`), `${JSON.stringify(output, null, 2)}\n`);
await writeFile(path.join(root, `${evaluationDir}/heldout_evaluation_results.json`), `${JSON.stringify({ schema: 'proofpath.rag.heldout-results.v1', generatedAt: output.generatedAt, ...heldoutResults, database_written: false, import_performed: false, publication_performed: false }, null, 2)}\n`);
await writeFile(path.join(root, 'catalogue/research/global/execution-slice-6.23-evidence-calibration-20261207/development_calibration_results.json'), `${JSON.stringify({ schema: 'proofpath.rag.development-results.v1', generatedAt: output.generatedAt, ...developmentResults, database_written: false, import_performed: false, publication_performed: false }, null, 2)}\n`);
const pct = value => value == null ? 'NOT RUN' : `${(value * 100).toFixed(1)}%`;
const table = (label, pair) => `| ${label} metric | Baseline | Improved |\n|---|---:|---:|\n| Answerable queries | ${pair.baseline.answerableQueryCount} | ${pair.improved.answerableQueryCount} |\n| Hit Rate@5 | ${pct(pair.baseline.answerable.hitRateAt5)} | ${pct(pair.improved.answerable.hitRateAt5)} |\n| Recall@5 | ${pct(pair.baseline.answerable.recallAt5)} | ${pct(pair.improved.answerable.recallAt5)} |\n| MRR | ${pair.baseline.answerable.mrr?.toFixed(3) ?? 'NOT RUN'} | ${pair.improved.answerable.mrr?.toFixed(3) ?? 'NOT RUN'} |\n| nDCG@5 | ${pair.baseline.answerable.ndcgAt5?.toFixed(3) ?? 'NOT RUN'} | ${pair.improved.answerable.ndcgAt5?.toFixed(3) ?? 'NOT RUN'} |\n| Precision@5 | ${pct(pair.baseline.answerable.precisionAt5)} | ${pct(pair.improved.answerable.precisionAt5)} |\n| Correct abstention | ${pct(pair.baseline.noAnswer.correctAbstentionRate)} | ${pct(pair.improved.noAnswer.correctAbstentionRate)} |`;
const report = `# Slice 6.23 Retrieval Methodology Report\n\n## Verdict\n\n**PASS — methodology corrected; conservative threshold calibrated offline.**\n\nThe previous aggregate treated correctly empty no-answer results as conventional retrieval hits. This report separates answerable and explicit no-answer labels. Baseline and improved runs use the same records, labels, k=5 and formulas. The improved path applies a minimum evidence score of 10; this prevents a lone generic token from producing a catalogue hit.\n\n## Formula and limitation\n\nPrecision@5 is relevant returned records divided by **5**, averaged over answerable queries. It is not divided by the result count. Because each answerable label currently contains one expected record and no independently signed graded relevance judgments, this is a bounded diagnostic rather than a broad semantic precision claim.\n\n${table('Golden set', goldenResults)}\n\n## No-answer and citation status\n\nThe no-answer subset reports correct abstention, false-positive retrieval and unsupported-result rates. “Unsupported” means a result was returned for an explicit no-answer label; it is not a semantic claim-support judgment. Citation checks cover record-ID validity, fixture-record existence, source URL presence and SHA-256 syntax only. SHA-256 bytes recomputation, URL availability and claim-to-source support are **NOT RUN**.\n\n## Calibration and held-out evaluation\n\nThe development/calibration set is repository-audited, pending independent human sign-off, and is not held-out evidence. The frozen held-out set was not used to choose the threshold; its labels are repository-audited and also await independent human sign-off. This limitation is explicit.\n\n- Development queries: ${developmentResults.improved.queryCount}; improved correct abstention: ${pct(developmentResults.improved.noAnswer.correctAbstentionRate)} (calibration-only)\n- Held-out answerable queries: ${heldoutResults.improved.answerableQueryCount}\n- Held-out no-answer queries: ${heldoutResults.improved.noAnswerQueryCount}\n- Improved held-out Hit Rate@5: ${pct(heldoutResults.improved.answerable.hitRateAt5)}\n- Improved held-out correct abstention: ${pct(heldoutResults.improved.noAnswer.correctAbstentionRate)}\n\n## Reproducibility\n\nRun \`npm run rag:evaluate\`. Outputs are written to the golden/held-out evaluation directory and the Slice 6.23 calibration directory. All output flags are \`database_written=false\`, \`import_performed=false\`, and \`publication_performed=false\`.\n`;
await writeFile(path.join(root, 'docs/SLICE_6_23_RETRIEVAL_METHODOLOGY_REPORT.md'), report);
console.log(JSON.stringify(output));
