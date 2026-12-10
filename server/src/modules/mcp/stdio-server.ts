import { createInterface } from 'node:readline';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseCsv } from '../data-lifecycle/pipeline.js';
import { retrieveLexical, type RetrievalRecord } from '../data-lifecycle/retrieval.js';
import { evaluateEligibility, type EligibilityRule, type StudentEligibilityProfile } from '../intelligence/eligibility.js';

const root = process.cwd();
const source = path.join(root, 'research-preview/candidate_ingestion_preview.json');
let recordsPromise: Promise<RetrievalRecord[]> | undefined;
function loadResearchRecords() {
  recordsPromise ??= readFile(source, 'utf8').then(text => {
    const preview = JSON.parse(text) as { records?: Array<Record<string, unknown>> };
    return (preview.records ?? []).map((candidate, index): RetrievalRecord => {
      const normalized = (candidate.normalized ?? candidate.raw ?? {}) as Record<string, unknown>;
      const id = String(candidate.canonicalId ?? normalized.canonical_id ?? candidate.stableKey ?? `candidate-${index + 1}`);
      return {
        candidate_id: id,
        canonical_entity_id: id,
        record_type: candidate.recordType ?? normalized.recordType,
        official_name: normalized.display_name ?? normalized.official_name ?? normalized.institution_name ?? normalized.organization,
        title: normalized.official_title ?? normalized.program_title ?? normalized.title ?? normalized.award_name,
        country_code: normalized.country_code,
        current_cycle: normalized.current_cycle ?? normalized.entry_cycle,
        review_state: candidate.reviewState ?? 'review_required',
        verification_status: normalized.verification_status ?? 'not_verified',
        import_ready: false,
        source_artifact: 'research-preview/candidate_ingestion_preview.json',
        citations_available: false,
      };
    });
  }).catch(error => {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') return [];
    throw error;
  });
  return recordsPromise;
}
type ReadOnlyTool = { name: string; description: string; inputSchema: { type: string; properties: Record<string, unknown>; required?: string[] } };
export const tools: ReadOnlyTool[] = [
  { name: 'search_catalogue', description: 'Read-only lexical search over retained, unpublished candidate research. Results identify their review state; source citations are not asserted unless attached by a later evidence workflow.', inputSchema: { type: 'object', properties: { query: { type: 'string', maxLength: 200 }, limit: { type: 'number', maximum: 10 } }, required: ['query'] } },
  { name: 'get_data_quality_summary', description: 'Read-only summary of the latest offline data lifecycle run.', inputSchema: { type: 'object', properties: {} } },
  { name: 'evaluate_bangladesh_eligibility', description: 'Runs the existing deterministic eligibility evaluator with supplied synthetic profile fields; it never converts grades or guarantees admission.', inputSchema: { type: 'object', properties: { countryCode: { type: 'string' }, qualificationType: { type: 'string' }, degreeLevel: { type: 'string' }, sourceId: { type: 'string' }, sourceSha256: { type: 'string' }, verificationStatus: { type: 'string' } }, required: ['countryCode'] } },
];
export function parseMcpLine(line: string): any {
  const message = JSON.parse(line);
  if (!message || typeof message !== 'object' || Array.isArray(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string') throw new Error('Invalid JSON-RPC request');
  return message;
}
export async function dispatchMcpMessage(message: any): Promise<Record<string, unknown> | null> {
  if (message.method === 'notifications/initialized') return null;
  if (message.method === 'initialize') return { jsonrpc: '2.0', id: message.id, result: { protocolVersion: '2025-11-25', capabilities: { tools: {} }, serverInfo: { name: 'proofpath-offline-mcp', version: '0.1.0' } } };
  if (message.method === 'tools/list') return { jsonrpc: '2.0', id: message.id, result: { tools } };
  if (message.method !== 'tools/call') return { jsonrpc: '2.0', id: message.id, error: { code: -32601, message: 'Method not supported' } };
  const name = message.params?.name; const args = message.params?.arguments ?? {};
  if (!tools.some(tool => tool.name === name)) return { jsonrpc: '2.0', id: message.id, error: { code: -32602, message: 'Unknown read-only tool' } };
  if (name === 'search_catalogue') {
    if (typeof args.query !== 'string' || args.query.length > 200) return { jsonrpc: '2.0', id: message.id, error: { code: -32602, message: 'query is required and must be <= 200 characters' } };
    const records = await loadResearchRecords(); const hits = retrieveLexical(records, args.query, Math.min(10, Math.max(1, Number(args.limit) || 5)));
    return { jsonrpc: '2.0', id: message.id, result: { content: [{ type: 'text', text: JSON.stringify({ records: hits.map(hit => hit.record), data_source: 'review-only-candidate-preview', database_written: false, publication_performed: false }) }], isError: false } };
  }
  if (name === 'get_data_quality_summary') {
    try { const summary = JSON.parse(await readFile(path.join(root, 'catalogue/research/global/execution-slice-6.19-data-lifecycle-20261207/run_manifest.json'), 'utf8')); return { jsonrpc: '2.0', id: message.id, result: { content: [{ type: 'text', text: JSON.stringify({ metrics: summary.metrics, database_written: false }) }], isError: false } }; }
    catch { return { jsonrpc: '2.0', id: message.id, result: { content: [{ type: 'text', text: JSON.stringify({ status: 'NOT_RUN', reason: 'No offline run manifest found', database_written: false }) }], isError: false } }; }
  }
  if (name === 'evaluate_bangladesh_eligibility') {
    const profile: StudentEligibilityProfile = { nationalityCode: String(args.countryCode).toUpperCase(), residenceCountryCode: String(args.countryCode).toUpperCase(), qualificationType: args.qualificationType ?? 'unknown', degreeLevel: args.degreeLevel ?? 'undergraduate' };
    const rule: EligibilityRule = { ruleType: 'qualification', operator: 'one_of', valueState: args.qualificationType ? 'known' : 'unknown', value: ['hsc', 'diploma', 'a_level', 'ib'], label: 'qualification route', sourceId: args.sourceId ?? null, sourceSha256: args.sourceSha256 ?? null, verificationStatus: args.verificationStatus ?? null };
    const assessment = evaluateEligibility(profile, [rule]);
    return { jsonrpc: '2.0', id: message.id, result: { content: [{ type: 'text', text: JSON.stringify({ ...assessment, database_written: false, publication_performed: false }) }], isError: false } };
  }
  return { jsonrpc: '2.0', id: message.id, error: { code: -32602, message: 'Tool dispatch failed' } };
}
export function startMcpStdio() {
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', line => { if (!line.trim()) return; try { const message = parseMcpLine(line); void dispatchMcpMessage(message).then(response => { if (response) process.stdout.write(`${JSON.stringify(response)}\n`); }).catch(cause => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32000, message: cause instanceof Error ? cause.message : 'Request failed' } })}\n`)); } catch (cause) { process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: cause instanceof Error ? cause.message : 'Parse error' } })}\n`); } });
}
