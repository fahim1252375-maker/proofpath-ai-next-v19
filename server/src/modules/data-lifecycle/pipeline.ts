import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parsePdf, parseXlsx } from './formats.js';

export type DataFormat = 'csv' | 'json' | 'html' | 'xlsx' | 'pdf';
export type ParsedRecord = { sourceFile: string; sourceFormat: DataFormat; rowNumber: number; values: Record<string, unknown> };
export type QualityFinding = { severity: 'error' | 'warning' | 'review_required'; code: string; sourceFile: string; rowNumber: number; message: string; field?: string };
export type LineageRecord = { sourceFile: string; sourceHash: string; rowNumber: number; sourceId: string | null; candidateId: string | null; field: string | null; rawValue: string | null; normalizedValue: string | null; reviewState: string };
export type IngestionRun = {
  schema: 'proofpath.data-lifecycle.run.v1';
  runId: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  databaseWritten: false;
  inputs: Array<{ path: string; format: DataFormat; sha256: string; bytes: number; status: 'parsed' | 'failed'; error?: string }>;
  metrics: { inputArtifactCount: number; parsedRowCount: number; normalizedRowCount: number; validRowCount: number; invalidRowCount: number; duplicateFindingCount: number; sourceHashCount: number; errorCount: number; warningCount: number; reviewRequiredCount: number };
  qualityFindings: QualityFinding[];
  lineage: LineageRecord[];
  outputs: string[];
};

export const DEFAULT_INPUTS = [
  'catalogue/research/global/execution-slice-6.2-catalogue-governance-20261207/catalogue_research.csv',
  'catalogue/research/global/execution-slice-6.3-reviewer-workbench-20261207/evidence_review_matrix.csv',
  'catalogue/research/global/coverage-completion-tranche5a-20261205/data/canonical-entity-registry.csv',
  'catalogue/research/global/coverage-completion-tranche5a-20261205/data/canonical-award-registry.csv',
  'catalogue/research/global/execution-slice-6.15-preflight-20261207/machine_readable_summary.json',
];

export function sha256(content: Buffer | string) {
  return createHash('sha256').update(content).digest('hex');
}

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = []; let field = ''; let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"') { if (quoted && text[i + 1] === '"') { field += '"'; i += 1; } else quoted = !quoted; }
    else if (char === ',' && !quoted) { row.push(field); field = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) { if (char === '\r' && text[i + 1] === '\n') i += 1; row.push(field); if (row.some(value => value.trim())) rows.push(row); row = []; field = ''; }
    else field += char;
  }
  if (field || row.length) { row.push(field); if (row.some(value => value.trim())) rows.push(row); }
  const headers = (rows.shift() ?? []).map(header => header.trim());
  return rows.map(values => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ''])));
}

function decodeHtml(value: string) {
  return value.replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;/gi, "'").replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code))).replace(/\s+/g, ' ').trim();
}

/**
 * Parse simple, server-side HTML tables without executing markup or fetching
 * remote resources. This deliberately supports a narrow, auditable subset:
 * the first header row supplies field names and subsequent rows become
 * records. A metadata-only page becomes one record from safe meta tags.
 */
export function parseHtml(text: string): Record<string, string>[] {
  if (Buffer.byteLength(text, 'utf8') > 10 * 1024 * 1024) throw new Error('HTML input exceeds the 10 MB safety limit.');
  const tables = [...text.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)].map(match => match[1]);
  for (const table of tables) {
    const rows = [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(match => [...match[1].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map(cell => decodeHtml(cell[1].replace(/<[^>]+>/g, ' '))));
    if (rows.length < 2 || !rows[0].length) continue;
    const headers = rows[0].map((value, index) => decodeHtml(value) || `column_${index + 1}`);
    return rows.slice(1).filter(row => row.some(Boolean)).map(row => Object.fromEntries(headers.map((header, index) => [header, decodeHtml(row[index] ?? '')])));
  }
  const metadata = [...text.matchAll(/<meta\b[^>]*\b(?:name|property)=["']([^"']+)["'][^>]*\bcontent=["']([^"']*)["'][^>]*>/gi)].map(match => [decodeHtml(match[1]), decodeHtml(match[2])] as const);
  const title = text.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const values = Object.fromEntries(metadata);
  if (title) values.title = decodeHtml(title.replace(/<[^>]+>/g, ' '));
  return Object.keys(values).length ? [values] : [];
}

export function normalizeValue(key: string, value: unknown) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  if (key.toLowerCase().includes('country') && /^[a-z]{2}$/i.test(raw)) return raw.toUpperCase();
  if (key.toLowerCase().includes('currency') && /^[a-z]{3}$/i.test(raw)) return raw.toUpperCase();
  if (/date|timestamp|retriev|checked/i.test(key)) return raw.replace(/\s+/g, ' ');
  return raw.replace(/\s+/g, ' ');
}

export function normalizeRecord(record: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [key.trim(), normalizeValue(key, value)]));
}

export function validateRecord(record: Record<string, unknown>, sourceFile: string, rowNumber: number): QualityFinding[] {
  const findings: QualityFinding[] = [];
  const candidate = String(record.candidate_id ?? record.candidateId ?? record.external_key ?? record.record_key ?? record._ingestion_record_key ?? '').trim();
  const sourceId = String(record.source_id ?? record.sourceId ?? '').trim();
  if (!candidate && !sourceId) findings.push({ severity: 'error', code: 'MISSING_STABLE_ID', sourceFile, rowNumber, message: 'No candidate, source or external stable identifier was supplied.' });
  const url = String(record.source_url ?? record.primary_source_url ?? record.url ?? '').trim();
  if (url && !/^https?:\/\/[^\s]+$/i.test(url)) findings.push({ severity: 'error', code: 'INVALID_SOURCE_URL', sourceFile, rowNumber, field: 'source_url', message: 'Source URL is not an absolute HTTP(S) URL.' });
  const hash = String(record.snapshot_sha256 ?? record.primary_snapshot_sha256 ?? record.sha256 ?? '').trim();
  if (hash && !/^[a-f0-9]{64}$/i.test(hash)) findings.push({ severity: 'error', code: 'INVALID_SHA256', sourceFile, rowNumber, field: 'sha256', message: 'Source hash is not a 64-character SHA-256 value.' });
  if (/pending|unknown|review_required|unresolved/i.test(Object.values(record).join(' '))) findings.push({ severity: 'review_required', code: 'HUMAN_REVIEW_REQUIRED', sourceFile, rowNumber, message: 'Record contains pending, unknown or review-required evidence.' });
  if (/deadline|closing|opening/i.test(Object.keys(record).join(' ')) && !Object.values(record).some(value => String(value ?? '').trim())) findings.push({ severity: 'warning', code: 'MISSING_CYCLE_EVIDENCE', sourceFile, rowNumber, message: 'Cycle/deadline fields are empty.' });
  return findings;
}

export async function readInput(root: string, relativePath: string): Promise<{ input: IngestionRun['inputs'][number]; records: ParsedRecord[]; hash: string }> {
  const absolute = path.join(root, relativePath);
  try {
    const buffer = await readFile(absolute);
    const lower = relativePath.toLowerCase();
    const format: DataFormat = lower.endsWith('.json') ? 'json' : lower.endsWith('.html') || lower.endsWith('.htm') ? 'html' : lower.endsWith('.xlsx') ? 'xlsx' : lower.endsWith('.pdf') ? 'pdf' : 'csv';
    const text = buffer.toString('utf8');
    const parsed = format === 'json' ? JSON.parse(text) : format === 'html' ? parseHtml(text) : format === 'xlsx' ? await parseXlsx(buffer) : format === 'pdf' ? await parsePdf(buffer) : parseCsv(text);
    const values = Array.isArray(parsed) ? parsed : [{ value: parsed }];
    const records = values.map((value, index) => ({ sourceFile: relativePath, sourceFormat: format, rowNumber: index + 2, values: (value && typeof value === 'object' ? value : { value }) as Record<string, unknown> }));
    return { input: { path: relativePath, format, sha256: sha256(buffer), bytes: buffer.byteLength, status: 'parsed' }, records, hash: sha256(buffer) };
  } catch (error) {
    const lower = relativePath.toLowerCase();
    const format: DataFormat = lower.endsWith('.json') ? 'json' : lower.endsWith('.html') || lower.endsWith('.htm') ? 'html' : lower.endsWith('.xlsx') ? 'xlsx' : lower.endsWith('.pdf') ? 'pdf' : 'csv';
    return { input: { path: relativePath, format, sha256: '', bytes: 0, status: 'failed', error: error instanceof Error ? error.message : 'Unknown input error' }, records: [], hash: '' };
  }
}

export async function runIngestion(root: string, inputPaths = DEFAULT_INPUTS): Promise<{ run: IngestionRun; parsed: ParsedRecord[]; normalized: ParsedRecord[]; findings: QualityFinding[]; duplicates: QualityFinding[]; lineage: LineageRecord[] }> {
  const startedAt = new Date();
  const inputs: IngestionRun['inputs'] = []; const parsed: ParsedRecord[] = [];
  for (const inputPath of inputPaths) { const result = await readInput(root, inputPath); inputs.push(result.input); parsed.push(...result.records); }
  const normalized = parsed.map(record => {
    const values = normalizeRecord(record.values);
    const hasStableId = String(values.candidate_id ?? values.candidateId ?? values.external_key ?? values.source_id ?? values.sourceId ?? '').trim();
    if (hasStableId) return { ...record, values };
    return { ...record, values: { ...values, _ingestion_record_key: `row-${sha256(`${record.sourceFile}:${record.rowNumber}:${JSON.stringify(values)}`).slice(0, 20)}` } };
  });
  const findings = normalized.flatMap(record => {
    const originalId = String(record.values.candidate_id ?? record.values.candidateId ?? record.values.external_key ?? record.values.source_id ?? record.values.sourceId ?? '').trim();
    const generated = !originalId && Boolean(record.values._ingestion_record_key);
    const generatedFinding: QualityFinding[] = generated ? [{ severity: 'review_required', code: 'GENERATED_RECORD_KEY', sourceFile: record.sourceFile, rowNumber: record.rowNumber, field: '_ingestion_record_key', message: 'A deterministic ingestion key was assigned because the source row has no stable source identifier; human identity review remains required.' }] : [];
    return [...validateRecord(record.values, record.sourceFile, record.rowNumber), ...generatedFinding];
  });
  const seen = new Map<string, ParsedRecord>(); const duplicates: QualityFinding[] = [];
  for (const record of normalized) {
    const key = String(record.values.source_id ?? record.values.candidate_id ?? record.values.external_key ?? '').trim().toLowerCase();
    if (!key) continue;
    if (seen.has(key)) duplicates.push({ severity: 'review_required', code: 'DUPLICATE_STABLE_ID', sourceFile: record.sourceFile, rowNumber: record.rowNumber, message: `Stable identifier duplicates ${seen.get(key)!.sourceFile}:${seen.get(key)!.rowNumber}.` });
    else seen.set(key, record);
  }
  const allFindings = [...findings, ...duplicates];
  const lineage = normalized.flatMap(record => {
    const source = inputs.find(input => input.path === record.sourceFile);
    const sourceId = String(record.values.source_id ?? record.values.sourceId ?? '').trim() || null;
    const candidateId = String(record.values.candidate_id ?? record.values.candidateId ?? '').trim() || null;
    return Object.entries(record.values).filter(([, value]) => String(value).trim()).slice(0, 25).map(([field, value]) => ({ sourceFile: record.sourceFile, sourceHash: source?.sha256 ?? '', rowNumber: record.rowNumber, sourceId, candidateId, field, rawValue: String(value), normalizedValue: normalizeValue(field, value), reviewState: /pending|unknown|review_required|unresolved/i.test(String(value)) ? 'HUMAN_REVIEW_REQUIRED' : 'PENDING_VERIFICATION' }));
  });
  const finishedAt = new Date(); const errors = allFindings.filter(finding => finding.severity === 'error').length;
  const run: IngestionRun = { schema: 'proofpath.data-lifecycle.run.v1', runId: `local-${finishedAt.toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}`, startedAt: startedAt.toISOString(), finishedAt: finishedAt.toISOString(), durationMs: finishedAt.getTime() - startedAt.getTime(), databaseWritten: false, inputs, metrics: { inputArtifactCount: inputs.length, parsedRowCount: parsed.length, normalizedRowCount: normalized.length, validRowCount: normalized.length - new Set(allFindings.filter(finding => finding.severity === 'error').map(finding => `${finding.sourceFile}:${finding.rowNumber}`)).size, invalidRowCount: new Set(allFindings.filter(finding => finding.severity === 'error').map(finding => `${finding.sourceFile}:${finding.rowNumber}`)).size, duplicateFindingCount: duplicates.length, sourceHashCount: inputs.filter(input => input.sha256).length, errorCount: errors, warningCount: allFindings.filter(finding => finding.severity === 'warning').length, reviewRequiredCount: allFindings.filter(finding => finding.severity === 'review_required').length }, qualityFindings: allFindings, lineage, outputs: [] };
  return { run, parsed, normalized, findings, duplicates, lineage };
}
