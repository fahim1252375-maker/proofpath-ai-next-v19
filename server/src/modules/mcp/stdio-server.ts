import { createInterface } from 'node:readline';
import { catalogueTools, executeCatalogueTool, isCatalogueToolName } from './catalogue-tools.js';

/** Local developer transport. It can read published catalogue data only; the deployed student transport is authenticated in catalogue-router.ts. */
export const tools = catalogueTools;
const CURRENT_PROTOCOL_VERSION = '2026-07-28';
const LEGACY_PROTOCOL_VERSION = '2025-11-25';
const serverInfo = { name: 'proofpath-catalogue', version: '1.0.0' };

function result(message: any, value: Record<string, unknown>): Record<string, unknown> {
  const metadata = message.params?._meta;
  const modern = metadata?.['io.modelcontextprotocol/protocolVersion'] === CURRENT_PROTOCOL_VERSION || message.method === 'server/discover';
  const modernResult = modern
    ? { ...value, resultType: 'complete', _meta: { ...(value._meta as Record<string, unknown> | undefined), 'io.modelcontextprotocol/serverInfo': serverInfo } }
    : value;
  return { jsonrpc: '2.0', id: message.id, result: modernResult };
}

export function parseMcpLine(line: string): any {
  const message = JSON.parse(line);
  if (!message || typeof message !== 'object' || Array.isArray(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string') throw new Error('Invalid JSON-RPC request');
  return message;
}

export async function dispatchMcpMessage(message: any): Promise<Record<string, unknown> | null> {
  if (message.method === 'notifications/initialized') return null;
  if (message.method === 'initialize') return result(message, { protocolVersion: LEGACY_PROTOCOL_VERSION, capabilities: { tools: {} }, serverInfo });
  if (message.method === 'server/discover') return result(message, { supportedVersions: [CURRENT_PROTOCOL_VERSION], capabilities: { tools: {} }, instructions: 'Read-only access to published ProofPath catalogue data with permitted official source references.', ttlMs: 60_000, cacheScope: 'public' });
  if (message.method === 'tools/list') return result(message, { tools, ttlMs: 60_000, cacheScope: 'public' });
  if (message.method !== 'tools/call') return { jsonrpc: '2.0', id: message.id, error: { code: -32601, message: 'Method not supported' } };
  const name = message.params?.name;
  if (!isCatalogueToolName(name)) return { jsonrpc: '2.0', id: message.id, error: { code: -32602, message: 'Unknown read-only catalogue tool' } };
  try {
    const structuredContent = await executeCatalogueTool(name, message.params?.arguments ?? {});
    return result(message, { content: [{ type: 'text', text: JSON.stringify(structuredContent) }], structuredContent, isError: false });
  } catch (error) {
    return result(message, { content: [{ type: 'text', text: error instanceof Error ? error.message : 'Catalogue tool request failed.' }], isError: true });
  }
}

export function startMcpStdio() {
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', line => {
    if (!line.trim()) return;
    try {
      const message = parseMcpLine(line);
      void dispatchMcpMessage(message).then(response => { if (response) process.stdout.write(`${JSON.stringify(response)}\n`); }).catch(() => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: message.id ?? null, error: { code: -32000, message: 'Catalogue tool request failed.' } })}\n`));
    } catch {
      process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Invalid JSON-RPC request.' } })}\n`);
    }
  });
}
