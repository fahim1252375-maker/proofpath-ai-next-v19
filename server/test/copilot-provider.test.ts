import { describe, expect, it } from 'vitest';
import { getAiProviderRuntimeStatus, getAiProviderStatus, resolveAiFallbackModel } from '../src/modules/copilot/provider.js';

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

  it('falls back to OpenAI aliases when generic settings are blank', () => {
    const status = getAiProviderStatus({ AI_PROVIDER: 'openai', AI_API_KEY: '  ', OPENAI_API_KEY: 'server-only', AI_MODEL: '', OPENAI_MODEL: 'gpt-test' });
    expect(status).toMatchObject({ state: 'configured', configured: true, provider: 'openai', model: 'gpt-test', liveInvocation: true });
    expect(JSON.stringify(status)).not.toContain('server-only');
  });

  it('infers OpenAI only when both conventional aliases are complete', () => {
    expect(getAiProviderStatus({ OPENAI_API_KEY: 'server-only', OPENAI_MODEL: 'gpt-test' })).toMatchObject({ provider: 'openai', configured: true });
    expect(getAiProviderStatus({ OPENAI_API_KEY: 'server-only' })).toMatchObject({ provider: 'none', configured: false });
  });

  it('enables local Ollama only with an explicit installed model and requires no API key', () => {
    expect(getAiProviderStatus({ AI_PROVIDER: 'ollama' })).toMatchObject({ state: 'unconfigured', provider: 'ollama', liveInvocation: false });
    const status = getAiProviderStatus({ AI_PROVIDER: 'ollama', AI_MODEL: 'local-test-model', AI_BASE_URL: 'https://must-not-be-used.invalid' });
    expect(status).toMatchObject({ state: 'configured', configured: true, provider: 'ollama', model: 'local-test-model', liveInvocation: true });
    expect(status.message).toContain('127.0.0.1 only');
    expect(JSON.stringify(status)).not.toContain('must-not-be-used');
  });

  it('reports the local model as unavailable when the loopback daemon is unreachable', async () => {
    const status = await getAiProviderRuntimeStatus({ AI_PROVIDER: 'ollama', AI_MODEL: 'qwen3.5:4b' }, async () => { throw new Error('connection refused'); });
    expect(status).toMatchObject({ state: 'unavailable', configured: false, provider: 'ollama', model: 'qwen3.5:4b', liveInvocation: false });
    expect(status.message).toContain('Guided catalogue responses remain available');
    expect(JSON.stringify(status)).not.toContain('connection refused');
  });

  it('reports an uninstalled local model as unavailable without exposing its name in the message', async () => {
    const status = await getAiProviderRuntimeStatus({ AI_PROVIDER: 'ollama', AI_MODEL: 'private-test-model' }, async () => new Response(JSON.stringify({ models: [{ name: 'other:4b', model: 'other:4b' }] }), { status: 200 }));
    expect(status).toMatchObject({ state: 'unavailable', configured: false, provider: 'ollama', liveInvocation: false });
    expect(status.message).not.toContain('private-test-model');
  });

  it('keeps local Ollama live only when the configured model is installed', async () => {
    const status = await getAiProviderRuntimeStatus({ AI_PROVIDER: 'ollama', AI_MODEL: 'qwen3.5:4b' }, async input => {
      expect(String(input)).toBe('http://127.0.0.1:11434/api/tags');
      return new Response(JSON.stringify({ models: [{ name: 'qwen3.5:4b', model: 'qwen3.5:4b' }] }), { status: 200 });
    });
    expect(status).toMatchObject({ state: 'configured', configured: true, provider: 'ollama', liveInvocation: true });
  });

  it('selects qwen3:4b as the default fallback only for the preferred qwen3.5:4b model', () => {
    expect(resolveAiFallbackModel({ AI_PROVIDER: 'ollama', AI_MODEL: 'qwen3.5:4b' })).toBe('qwen3:4b');
    expect(resolveAiFallbackModel({ AI_PROVIDER: 'ollama', AI_MODEL: 'qwen3:4b' })).toBeNull();
    expect(resolveAiFallbackModel({ AI_PROVIDER: 'openai', AI_MODEL: 'qwen3.5:4b' })).toBeNull();
  });

  it('reports the installed Ollama fallback when the preferred model is absent', async () => {
    const status = await getAiProviderRuntimeStatus({ AI_PROVIDER: 'ollama', AI_MODEL: 'qwen3.5:4b' }, async () => new Response(JSON.stringify({ models: [{ name: 'qwen3:4b', model: 'qwen3:4b' }] }), { status: 200 }));
    expect(status).toMatchObject({ state: 'configured', configured: true, provider: 'ollama', model: 'qwen3:4b', liveInvocation: true });
    expect(status.message).toContain('fallback is available');
  });

  it('sends structured completions only to the fixed Ollama loopback endpoint without credentials', async () => {
    let requestedUrl = '';
    let requestInit: RequestInit | undefined;
    const schema = { type: 'object', properties: { answer: { type: 'string' } }, required: ['answer'], additionalProperties: false };
    const fetchMock = async (input: string | URL, init?: RequestInit) => {
      requestedUrl = String(input);
      requestInit = init;
      return new Response(JSON.stringify({ message: { role: 'assistant', content: '{"answer":"local only"}' }, prompt_eval_count: 7, eval_count: 4 }), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    const provider = (await import('../src/modules/copilot/provider.js')).createAiProvider({ AI_PROVIDER: 'ollama', AI_MODEL: 'local-test-model', AI_BASE_URL: 'https://must-not-be-used.invalid', AI_API_KEY: 'must-not-be-sent', AI_MAX_RETRIES: '0' }, fetchMock);
    const result = await provider!.complete([{ role: 'developer', content: 'Return JSON.' }, { role: 'user', content: 'Synthetic question' }], new AbortController().signal, { name: 'answer', schema });
    expect(provider?.name).toBe('ollama');
    expect(requestedUrl).toBe('http://127.0.0.1:11434/api/chat');
    expect(new Headers(requestInit?.headers).has('authorization')).toBe(false);
    const body = JSON.parse(String(requestInit?.body));
    expect(body).toMatchObject({ model: 'local-test-model', stream: false, think: false, options: { num_predict: 512, temperature: 0.2 }, format: schema });
    expect(body.messages[0]).toMatchObject({ role: 'system' });
    expect(body.messages[0].content).toContain('never include analysis, deliberation, scratch work, or a preamble');
    expect(body.messages[0].content).toContain('Return JSON.');
    expect(body.messages[1]).toEqual({ role: 'user', content: 'Synthetic question' });
    expect(result).toEqual({ text: '{"answer":"local only"}', usage: { inputTokens: 7, outputTokens: 4, totalTokens: 11, neurons: null, responseId: null, model: 'local-test-model' } });
  });

  it('retries a missing preferred Ollama model with the fallback and attributes usage to the actual model', async () => {
    const requests: Array<Record<string, unknown>> = [];
    const provider = (await import('../src/modules/copilot/provider.js')).createAiProvider({ AI_PROVIDER: 'ollama', AI_MODEL: 'qwen3.5:4b', AI_MAX_RETRIES: '0' }, async (_input, init) => {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      requests.push(body);
      if (body.model === 'qwen3.5:4b') return new Response(JSON.stringify({ error: 'model not found' }), { status: 404 });
      return new Response(JSON.stringify({ message: { role: 'assistant', content: 'Grounded fallback answer.' }, prompt_eval_count: 9, eval_count: 3 }), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    const result = await provider!.complete([{ role: 'user', content: 'Synthetic question' }], new AbortController().signal);
    expect(requests.map(body => body.model)).toEqual(['qwen3.5:4b', 'qwen3:4b']);
    expect(result.usage.model).toBe('qwen3:4b');
    expect(result.text).toBe('Grounded fallback answer.');
  });

  it('streams local Ollama content, ignores internal reasoning, and records token usage', async () => {
    const chunks = [
      { message: { role: 'assistant', content: 'Grounded ' }, done: false },
      { message: { role: 'assistant', content: '', thinking: 'private internal reasoning' }, done: false },
      { message: { role: 'assistant', content: 'answer' }, done: false },
      { message: { role: 'assistant', content: '' }, done: true, prompt_eval_count: 21, eval_count: 5 },
    ];
    const fetchMock = async (_input: string | URL, init?: RequestInit) => {
      expect(JSON.parse(String(init?.body))).toMatchObject({ stream: true, think: false });
      return new Response(`${chunks.map(chunk => JSON.stringify(chunk)).join('\n')}\n`, { status: 200, headers: { 'content-type': 'application/x-ndjson' } });
    };
    const provider = (await import('../src/modules/copilot/provider.js')).createAiProvider({ AI_PROVIDER: 'ollama', AI_MODEL: 'local-test-model', AI_MAX_RETRIES: '0' }, fetchMock);
    const events = [];
    for await (const event of provider!.stream([{ role: 'developer', content: 'Use retrieved public context.' }, { role: 'user', content: 'Synthetic question' }], new AbortController().signal)) events.push(event);
    expect(events).toEqual([{ type: 'delta', delta: 'Grounded ' }, { type: 'delta', delta: 'answer' }, { type: 'completed', usage: { inputTokens: 21, outputTokens: 5, totalTokens: 26, neurons: null, responseId: null, model: 'local-test-model' } }]);
  });

  it('returns a sanitized unavailable-model error for local Ollama 404 responses', async () => {
    const provider = (await import('../src/modules/copilot/provider.js')).createAiProvider({ AI_PROVIDER: 'ollama', AI_MODEL: 'private-local-model', AI_MAX_RETRIES: '0' }, async () => new Response(JSON.stringify({ error: 'missing private-local-model' }), { status: 404 }));
    await expect(provider!.complete([{ role: 'user', content: 'Synthetic question' }], new AbortController().signal)).rejects.toMatchObject({ code: 'AI_LOCAL_MODEL_UNAVAILABLE', status: 503, message: expect.not.stringContaining('private-local-model') });
  });

  it('maps malformed Ollama JSON to a sanitized invalid-response error', async () => {
    const provider = (await import('../src/modules/copilot/provider.js')).createAiProvider({ AI_PROVIDER: 'ollama', AI_MODEL: 'local-test-model', AI_MAX_RETRIES: '0' }, async () => new Response('{not-json', { status: 200 }));
    await expect(provider!.complete([{ role: 'user', content: 'Synthetic question' }], new AbortController().signal)).rejects.toMatchObject({ code: 'AI_PROVIDER_INVALID_RESPONSE', status: 502 });
  });

  it('aborts a stalled local Ollama request at its configured timeout without retrying', async () => {
    let calls = 0;
    const provider = (await import('../src/modules/copilot/provider.js')).createAiProvider({ AI_PROVIDER: 'ollama', AI_MODEL: 'local-test-model', AI_REQUEST_TIMEOUT_MS: '1000', AI_MAX_RETRIES: '0' }, async (_input, init) => new Promise((_resolve, reject) => {
      calls += 1;
      const signal = init?.signal as AbortSignal;
      signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true });
    }));
    await expect(provider!.complete([{ role: 'user', content: 'Synthetic question' }], new AbortController().signal)).rejects.toMatchObject({ code: 'AI_PROVIDER_TIMEOUT', status: 504 });
    expect(calls).toBe(1);
  });

  it('caps retries for transient local Ollama failures at two attempts', async () => {
    let calls = 0;
    const provider = (await import('../src/modules/copilot/provider.js')).createAiProvider({ AI_PROVIDER: 'ollama', AI_MODEL: 'local-test-model', AI_MAX_RETRIES: '99' }, async () => {
      calls += 1;
      return new Response(JSON.stringify({ error: 'synthetic temporary failure' }), { status: 503 });
    });
    await expect(provider!.complete([{ role: 'user', content: 'Synthetic question' }], new AbortController().signal)).rejects.toMatchObject({ code: 'AI_LOCAL_PROVIDER_UNAVAILABLE', status: 503 });
    expect(calls).toBe(3);
  });

  it('bounds Ollama output even when the global token limit is higher', async () => {
    let requestBody: any;
    const provider = (await import('../src/modules/copilot/provider.js')).createAiProvider({ AI_PROVIDER: 'ollama', AI_MODEL: 'local-test-model', AI_MAX_OUTPUT_TOKENS: '4000' }, async (_input, init) => {
      requestBody = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ message: { role: 'assistant', content: 'Unknown from published evidence.' }, prompt_eval_count: 5, eval_count: 6 }), { status: 200 });
    });
    await provider!.complete([{ role: 'user', content: 'Synthetic question' }], new AbortController().signal);
    expect(requestBody.options).toMatchObject({ num_predict: 512, temperature: 0.2 });
    expect(requestBody.messages[0].role).toBe('system');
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
    expect(events).toEqual([{ type: 'delta', delta: 'Hello' }, { type: 'delta', delta: ' world' }, { type: 'completed', usage: { inputTokens: 12, outputTokens: 4, totalTokens: 16, neurons: null, responseId: 'resp_test' } }]);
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
    const provider = (await import('../src/modules/copilot/provider.js')).createAiProvider({ AI_PROVIDER: 'openai', OPENAI_API_KEY: 'server-only', OPENAI_MODEL: 'gpt-test', AI_EMBEDDING_MODEL: ' ', OPENAI_EMBEDDING_MODEL: 'text-embedding-test', AI_MAX_RETRIES: '0' }, fetchMock);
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

  it('enables Cloudflare only with the server-side account, token and reviewed free model', async () => {
    const base = { AI_PROVIDER: 'cloudflare', AI_MODEL: '@cf/zai-org/glm-4.7-flash', CLOUDFLARE_ACCOUNT_ID: 'account-test', CLOUDFLARE_API_TOKEN: 'server-only-token' };
    expect(getAiProviderStatus({ AI_PROVIDER: 'cloudflare', AI_MODEL: base.AI_MODEL, CLOUDFLARE_API_TOKEN: base.CLOUDFLARE_API_TOKEN })).toMatchObject({ state: 'unconfigured', provider: 'cloudflare', liveInvocation: false });
    expect(getAiProviderStatus(base)).toMatchObject({ state: 'configured', configured: true, provider: 'cloudflare', model: base.AI_MODEL, liveInvocation: true });
    expect(getAiProviderStatus({ ...base, AI_MODEL: '@cf/zai-org/glm-5.3' })).toMatchObject({ state: 'adapter_pending', configured: false, liveInvocation: false });
    expect(JSON.stringify(getAiProviderStatus(base))).not.toContain('server-only-token');
  });

  it('streams Cloudflare Chat Completions usage and neuron metadata without using the Responses endpoint', async () => {
    let requestedUrl = '';
    let requestInit: RequestInit | undefined;
    const fetchMock = async (input: string | URL, init?: RequestInit) => {
      requestedUrl = String(input);
      requestInit = init;
      return new Response([
        'data: {"id":"cf_stream","choices":[{"delta":{"content":"Grounded "}}]}',
        '',
        'data: {"id":"cf_stream","choices":[{"delta":{"content":"answer"}}]}',
        '',
        'data: {"id":"cf_stream","choices":[],"usage":{"prompt_tokens":21,"completion_tokens":5,"total_tokens":26,"neurons":1.25}}',
        '',
        'data: [DONE]',
        '',
      ].join('\n'), { status: 200, headers: { 'content-type': 'text/event-stream' } });
    };
    const provider = (await import('../src/modules/copilot/provider.js')).createAiProvider({ AI_PROVIDER: 'cloudflare', AI_MODEL: '@cf/zai-org/glm-4.7-flash', CLOUDFLARE_ACCOUNT_ID: 'account-test', CLOUDFLARE_API_TOKEN: 'server-only-token', AI_MAX_RETRIES: '0' }, fetchMock);
    expect(provider?.name).toBe('cloudflare');
    const events = [];
    for await (const event of provider!.stream([{ role: 'user', content: 'Find a published programme.' }], new AbortController().signal)) events.push(event);
    expect(requestedUrl).toBe('https://api.cloudflare.com/client/v4/accounts/account-test/ai/v1/chat/completions');
    expect(requestedUrl).not.toContain('/responses');
    expect(requestInit?.headers).toMatchObject({ authorization: 'Bearer server-only-token', accept: 'text/event-stream' });
    expect(JSON.parse(String(requestInit?.body))).toMatchObject({ model: '@cf/zai-org/glm-4.7-flash', stream: true, max_completion_tokens: 800, options: { rejectIfBusy: true } });
    expect(events).toEqual([
      { type: 'delta', delta: 'Grounded ' },
      { type: 'delta', delta: 'answer' },
      { type: 'completed', usage: { inputTokens: 21, outputTokens: 5, totalTokens: 26, neurons: 1.25, responseId: 'cf_stream' } },
    ]);
  });

  it('uses Cloudflare JSON mode and returns validated function-call data for the read-only tool executor', async () => {
    let requestBody: Record<string, any> = {};
    const fetchMock = async (_input: string | URL, init?: RequestInit) => {
      requestBody = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ id: 'cf_tool', choices: [{ message: { content: null, tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'search_universities', arguments: '{"query":"Helsinki","limit":2}' } }] } }], usage: { prompt_tokens: 8, completion_tokens: 4, total_tokens: 12, neurons: 0.75 } }), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    const provider = (await import('../src/modules/copilot/provider.js')).createAiProvider({ AI_PROVIDER: 'cloudflare', AI_MODEL: '@cf/zai-org/glm-4.7-flash', CLOUDFLARE_ACCOUNT_ID: 'account-test', CLOUDFLARE_API_TOKEN: 'server-only-token', AI_MAX_RETRIES: '0' }, fetchMock);
    const completion = await provider!.complete([{ role: 'developer', content: 'Use approved catalogue tools.' }, { role: 'user', content: 'Search published universities.' }], new AbortController().signal, undefined, [{ type: 'function', function: { name: 'search_universities', description: 'Read published universities only.', parameters: { type: 'object', properties: { query: { type: 'string' } }, additionalProperties: false } } }]);
    expect(requestBody).toMatchObject({ stream: false, tools: [{ type: 'function', function: { name: 'search_universities' } }], tool_choice: 'auto', options: { rejectIfBusy: true } });
    expect(completion).toMatchObject({ text: '', toolCalls: [{ id: 'call_1', type: 'function', function: { name: 'search_universities', arguments: '{"query":"Helsinki","limit":2}' } }], usage: { inputTokens: 8, outputTokens: 4, totalTokens: 12, neurons: 0.75, responseId: 'cf_tool' } });
  });

  it('assembles streamed Cloudflare function-call fragments for the server-side executor', async () => {
    const fetchMock = async (_input: string | URL, init?: RequestInit) => {
      expect(JSON.parse(String(init?.body)).tools).toHaveLength(1);
      return new Response([
        'data: {"id":"cf_tool_stream","choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_stream","type":"function","function":{"name":"search_universities","arguments":"{\\"query\\":"}}]}}]}',
        '',
        'data: {"id":"cf_tool_stream","choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"\\"Helsinki\\",\\"limit\\":2}"}}]}}]}',
        '',
        'data: {"id":"cf_tool_stream","choices":[],"usage":{"prompt_tokens":10,"completion_tokens":3,"total_tokens":13,"neurons":0.9}}',
        '',
        'data: [DONE]',
        '',
      ].join('\n'), { status: 200, headers: { 'content-type': 'text/event-stream' } });
    };
    const provider = (await import('../src/modules/copilot/provider.js')).createAiProvider({ AI_PROVIDER: 'cloudflare', AI_MODEL: '@cf/zai-org/glm-4.7-flash', CLOUDFLARE_ACCOUNT_ID: 'account-test', CLOUDFLARE_API_TOKEN: 'server-only-token', AI_MAX_RETRIES: '0' }, fetchMock);
    const events = [];
    for await (const event of provider!.stream([{ role: 'user', content: 'Find Helsinki universities.' }], new AbortController().signal, [{ type: 'function', function: { name: 'search_universities', description: 'Search published universities.', parameters: { type: 'object' } } }])) events.push(event);
    expect(events).toEqual([{ type: 'completed', usage: { inputTokens: 10, outputTokens: 3, totalTokens: 13, neurons: 0.9, responseId: 'cf_tool_stream' }, toolCalls: [{ id: 'call_stream', type: 'function', function: { name: 'search_universities', arguments: '{"query":"Helsinki","limit":2}' } }] }]);
  });

  it('uses provider JSON mode for structured responses and stops on the free daily quota error', async () => {
    let body: Record<string, any> = {};
    const provider = (await import('../src/modules/copilot/provider.js')).createAiProvider({ AI_PROVIDER: 'cloudflare', AI_MODEL: '@cf/zai-org/glm-4.7-flash', CLOUDFLARE_ACCOUNT_ID: 'account-test', CLOUDFLARE_API_TOKEN: 'server-only-token', AI_MAX_RETRIES: '2' }, async (_input, init) => {
      body = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ id: 'cf_json', choices: [{ message: { content: '{"answer":"Unknown","confidence":"unknown"}' } }], usage: { prompt_tokens: 5, completion_tokens: 5, total_tokens: 10, neurons: 0.5 } }), { status: 200 });
    });
    const structured = await provider!.complete([{ role: 'user', content: 'Return a JSON answer.' }], new AbortController().signal, { name: 'answer', schema: { type: 'object', properties: { answer: { type: 'string' } }, required: ['answer'] } });
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(body.messages[0].content).toContain('matching this schema');
    expect(structured.text).toBe('{"answer":"Unknown","confidence":"unknown"}');

    let attempts = 0;
    const limited = (await import('../src/modules/copilot/provider.js')).createAiProvider({ AI_PROVIDER: 'cloudflare', AI_MODEL: '@cf/zai-org/glm-4.7-flash', CLOUDFLARE_ACCOUNT_ID: 'account-test', CLOUDFLARE_API_TOKEN: 'server-only-token', AI_MAX_RETRIES: '2' }, async () => {
      attempts += 1;
      return new Response(JSON.stringify({ success: false, errors: [{ code: 3036 }] }), { status: 429 });
    });
    await expect(limited!.complete([{ role: 'user', content: 'try' }], new AbortController().signal)).rejects.toMatchObject({ code: 'AI_DAILY_QUOTA_EXHAUSTED', retryable: false });
    expect(attempts).toBe(1);
  });
});
