import { describe, expect, it } from 'vitest';
import { dispatchMcpMessage, parseMcpLine, tools } from '../src/modules/mcp/stdio-server.js';
import { evaluateEligibility } from '../src/modules/intelligence/eligibility.js';
describe('offline MCP contract', () => {
  it('exposes only the bounded published-catalogue tools', () => {
    expect(tools.map(tool => tool.name)).toEqual(['search_universities', 'get_university_details', 'search_programmes', 'compare_programmes', 'search_scholarships']);
    expect(tools.every(tool => !tool.name.includes('write'))).toBe(true);
    expect(JSON.stringify(tools)).not.toMatch(/reviewer|candidate_ingestion_preview|review_state/i);
  });
  it('keeps missing qualification evidence unknown through the deterministic engine', () => { const result = evaluateEligibility({ nationalityCode: 'BD', qualificationType: 'unknown' }, [{ ruleType: 'qualification', operator: 'one_of', valueState: 'unknown', value: ['hsc'], label: 'qualification route' }]); expect(result.result).toBe('conditional'); expect(result.checks[0].status).toBe('unknown'); });
  it('handles protocol discovery, notifications, unknown methods and invalid inputs', async () => {
    const initialized = await dispatchMcpMessage({ jsonrpc: '2.0', id: 1, method: 'initialize' });
    expect(initialized?.result).toMatchObject({ protocolVersion: '2025-11-25' });
    const discovered = await dispatchMcpMessage({ jsonrpc: '2.0', id: 5, method: 'server/discover', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' } } });
    expect(discovered?.result).toMatchObject({ resultType: 'complete', supportedVersions: ['2026-07-28'], _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'proofpath-catalogue' } } });
    expect(await dispatchMcpMessage({ jsonrpc: '2.0', method: 'notifications/initialized' })).toBeNull();
    expect((await dispatchMcpMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' }))?.result).toHaveProperty('tools');
    expect((await dispatchMcpMessage({ jsonrpc: '2.0', id: 3, method: 'unknown/method' }))?.error).toMatchObject({ code: -32601 });
    expect((await dispatchMcpMessage({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'search_universities', arguments: { query: 'x'.repeat(161) } } }))?.result).toMatchObject({ isError: true });
  });
  it('rejects malformed JSON-RPC lines before dispatch', () => {
    expect(() => parseMcpLine('{bad json')).toThrow();
    expect(() => parseMcpLine(JSON.stringify({ jsonrpc: '2.0', method: 7 }))).toThrow('Invalid JSON-RPC request');
  });
});
