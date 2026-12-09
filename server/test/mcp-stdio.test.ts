import { describe, expect, it } from 'vitest';
import { dispatchMcpMessage, parseMcpLine, tools } from '../src/modules/mcp/stdio-server.js';
import { evaluateEligibility } from '../src/modules/intelligence/eligibility.js';
describe('offline MCP contract', () => {
  it('exposes only bounded read-only tools', () => { expect(tools.map(tool => tool.name)).toEqual(['search_catalogue', 'get_data_quality_summary', 'evaluate_bangladesh_eligibility']); expect(tools.every(tool => !tool.name.includes('write'))).toBe(true); });
  it('keeps missing qualification evidence unknown through the deterministic engine', () => { const result = evaluateEligibility({ nationalityCode: 'BD', qualificationType: 'unknown' }, [{ ruleType: 'qualification', operator: 'one_of', valueState: 'unknown', value: ['hsc'], label: 'qualification route' }]); expect(result.result).toBe('conditional'); expect(result.checks[0].status).toBe('unknown'); });
  it('handles protocol discovery, notifications, unknown methods and invalid inputs', async () => {
    const initialized = await dispatchMcpMessage({ jsonrpc: '2.0', id: 1, method: 'initialize' });
    expect(initialized?.result).toMatchObject({ protocolVersion: '2025-11-25' });
    expect(await dispatchMcpMessage({ jsonrpc: '2.0', method: 'notifications/initialized' })).toBeNull();
    expect((await dispatchMcpMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' }))?.result).toHaveProperty('tools');
    expect((await dispatchMcpMessage({ jsonrpc: '2.0', id: 3, method: 'unknown/method' }))?.error).toMatchObject({ code: -32601 });
    expect((await dispatchMcpMessage({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'search_catalogue', arguments: { query: 'x'.repeat(201) } } }))?.error).toMatchObject({ code: -32602 });
  });
  it('rejects malformed JSON-RPC lines before dispatch', () => {
    expect(() => parseMcpLine('{bad json')).toThrow();
    expect(() => parseMcpLine(JSON.stringify({ jsonrpc: '2.0', method: 7 }))).toThrow('Invalid JSON-RPC request');
  });
});
