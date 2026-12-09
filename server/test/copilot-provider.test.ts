import { describe, expect, it } from 'vitest';
import { getAiProviderStatus } from '../src/modules/copilot/provider.js';

describe('Copilot provider boundary', () => {
  it('reports a safe unconfigured state without credentials', () => {
    const status = getAiProviderStatus({ AI_PROVIDER: 'none', AI_API_KEY: '' });
    expect(status).toMatchObject({ state: 'unconfigured', configured: false, provider: 'none', liveInvocation: false });
    expect(status.capabilities.groundedRetrieval).toBe(true);
  });

  it('does not enable live calls merely because a provider key exists', () => {
    const status = getAiProviderStatus({ AI_PROVIDER: 'anthropic', AI_API_KEY: 'test-only', AI_MODEL: 'example-model' });
    expect(status).toMatchObject({ state: 'adapter_pending', configured: false, provider: 'anthropic', model: 'example-model', liveInvocation: false });
    expect(status.message).toContain('no enabled adapter');
  });

  it('treats unknown providers as unconfigured', () => {
    const status = getAiProviderStatus({ AI_PROVIDER: 'unknown', AI_API_KEY: 'test-only' });
    expect(status.state).toBe('unconfigured');
    expect(status.provider).toBe('none');
  });

  it('accepts the conventional OpenAI secret aliases without exposing them', () => {
    const status = getAiProviderStatus({ AI_PROVIDER: 'openai', OPENAI_API_KEY: 'server-only', OPENAI_MODEL: 'gpt-test' });
    expect(status).toMatchObject({ state: 'configured', configured: true, provider: 'openai', model: 'gpt-test', liveInvocation: true });
    expect(status.capabilities.structuredOutputs).toBe(true);
  });

  it('infers OpenAI only when both conventional aliases are complete', () => {
    expect(getAiProviderStatus({ OPENAI_API_KEY: 'server-only', OPENAI_MODEL: 'gpt-test' })).toMatchObject({ provider: 'openai', configured: true });
    expect(getAiProviderStatus({ OPENAI_API_KEY: 'server-only' })).toMatchObject({ provider: 'none', configured: false });
  });

  it('streams Responses API deltas and extracts completion usage', async () => {
    const calls: RequestInit[] = [];
    const fetchMock = async (_input: string | URL, init?: RequestInit) => {
      calls.push(init ?? {});
      return new Response([
        'event: response.output_text.delta',
        'data: {"type":"response.output_text.delta","delta":"Hello"}',
        '',
        'event: response.output_text.delta',
        'data: {"type":"response.output_text.delta","delta":" world"}',
        '',
        'event: response.completed',
        'data: {"type":"response.completed","response":{"id":"resp_test","usage":{"input_tokens":12,"output_tokens":4,"total_tokens":16}}}',
        '',
      ].join('\n'), { status: 200 });
    };
    const provider = (await import('../src/modules/copilot/provider.js')).createAiProvider({ AI_PROVIDER: 'openai', AI_API_KEY: 'test-only', AI_MODEL: 'test-model', AI_MAX_RETRIES: '0' }, fetchMock);
    expect(provider).not.toBeNull();
    const events = [];
    for await (const event of provider!.stream([{ role: 'user', content: 'Hello?' }], new AbortController().signal)) events.push(event);
    expect(events).toEqual([{ type: 'delta', delta: 'Hello' }, { type: 'delta', delta: ' world' }, { type: 'completed', usage: { inputTokens: 12, outputTokens: 4, totalTokens: 16, responseId: 'resp_test' } }]);
    expect(calls[0].headers).toMatchObject({ authorization: 'Bearer test-only', accept: 'text/event-stream' });
    expect(JSON.parse(String(calls[0].body))).toMatchObject({ model: 'test-model', stream: true, max_output_tokens: 800 });
  });

  it('maps provider authentication failures without exposing the key', async () => {
    const fetchMock = async () => new Response(JSON.stringify({ error: { code: 'invalid_api_key' } }), { status: 401, headers: { 'content-type': 'application/json' } });
    const provider = (await import('../src/modules/copilot/provider.js')).createAiProvider({ AI_PROVIDER: 'openai', AI_API_KEY: 'secret-that-must-not-leak', AI_MODEL: 'test-model', AI_MAX_RETRIES: '0' }, fetchMock);
    await expect(async () => { for await (const _event of provider!.stream([{ role: 'user', content: 'Hello?' }], new AbortController().signal)) { /* consume */ } }).rejects.toMatchObject({ code: 'AI_PROVIDER_AUTH_FAILED', status: 502 });
  });

  it('supports structured JSON output without exposing provider credentials', async () => {
    const fetchMock = async (_input: string | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      expect(body.stream).toBe(false);
      expect(body.text.format.type).toBe('json_schema');
      return new Response(JSON.stringify({ id: 'resp_structured', output_text: '{"answer":"Synthetic answer","confidence":"unknown"}', usage: { input_tokens: 7, output_tokens: 5, total_tokens: 12 } }), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    const provider = (await import('../src/modules/copilot/provider.js')).createAiProvider({ AI_PROVIDER: 'openai', OPENAI_API_KEY: 'server-only', OPENAI_MODEL: 'gpt-test', AI_MAX_RETRIES: '0' }, fetchMock);
    const result = await provider!.complete([{ role: 'developer', content: 'Return JSON.' }, { role: 'user', content: 'Synthetic question' }], new AbortController().signal, { name: 'answer', schema: { type: 'object', properties: { answer: { type: 'string' } }, required: ['answer'], additionalProperties: false } });
    expect(result).toMatchObject({ text: '{"answer":"Synthetic answer","confidence":"unknown"}', usage: { inputTokens: 7, outputTokens: 5, totalTokens: 12, responseId: 'resp_structured' } });
  });

  it('generates and validates bounded embedding batches', async () => {
    const fetchMock = async (_input: string | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      expect(body.model).toBe('text-embedding-test');
      expect(body.input).toEqual(['first', 'second']);
      return new Response(JSON.stringify({ model: 'text-embedding-test', data: [{ index: 1, embedding: [0.2, 0.3] }, { index: 0, embedding: [0.1, 0.2] }], usage: { prompt_tokens: 9, total_tokens: 9 } }), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    const provider = (await import('../src/modules/copilot/provider.js')).createAiProvider({ AI_PROVIDER: 'openai', OPENAI_API_KEY: 'server-only', OPENAI_MODEL: 'gpt-test', OPENAI_EMBEDDING_MODEL: 'text-embedding-test', AI_MAX_RETRIES: '0' }, fetchMock);
    const result = await provider!.embed(['first', 'second'], new AbortController().signal);
    expect(result).toEqual([
      { vector: [0.1, 0.2], model: 'text-embedding-test', inputTokens: 9, totalTokens: 9 },
      { vector: [0.2, 0.3], model: 'text-embedding-test', inputTokens: 9, totalTokens: 9 },
    ]);
  });

  it('refuses embeddings when the model is not configured', async () => {
    const provider = (await import('../src/modules/copilot/provider.js')).createAiProvider({ AI_PROVIDER: 'openai', OPENAI_API_KEY: 'server-only', OPENAI_MODEL: 'gpt-test' }, async () => new Response('{}'));
    await expect(provider!.embed('synthetic text', new AbortController().signal)).rejects.toMatchObject({ code: 'AI_EMBEDDING_UNCONFIGURED', status: 503 });
  });
});
