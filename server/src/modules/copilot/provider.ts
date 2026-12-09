import { setTimeout as sleep } from 'node:timers/promises';

export type AiProviderName = 'none' | 'openai' | 'anthropic' | 'custom';
export type AiProviderState = 'unconfigured' | 'adapter_pending' | 'configured' | 'unavailable';

export type AiProviderStatus = {
  state: AiProviderState;
  configured: boolean;
  provider: AiProviderName;
  model: string | null;
  liveInvocation: boolean;
  capabilities: {
    streaming: boolean;
    structuredOutputs: boolean;
    groundedRetrieval: true;
    citations: true;
    documentAnalysis: false;
  };
  message: string;
};

export type AiInputMessage = { role: 'developer' | 'user' | 'assistant'; content: string };
export type AiUsage = { inputTokens: number | null; outputTokens: number | null; totalTokens: number | null; responseId: string | null };
export type AiEmbedding = { vector: number[]; model: string; inputTokens: number | null; totalTokens: number | null };
export type AiStreamEvent =
  | { type: 'delta'; delta: string }
  | { type: 'completed'; usage: AiUsage };

export type AiResponseFormat = {
  name: string;
  schema: Record<string, unknown>;
  strict?: boolean;
};

export type AiCompletion = { text: string; usage: AiUsage };

export class AiProviderError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly retryable = false,
    public readonly retryAfterMs: number | null = null,
  ) {
    super(message);
    this.name = 'AiProviderError';
  }
}

type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;
type ProviderConfig = {
  apiKey: string;
  model: string;
  embeddingModel: string | null;
  baseUrl: string;
  timeoutMs: number;
  maxOutputTokens: number;
  maxRetries: number;
  inputCostPer1k: number;
  outputCostPer1k: number;
};

/**
 * Keep the public configuration names stable while accepting the conventional
 * OpenAI names used by deployment secret stores. Both values are read only on
 * the server; the browser never receives either key.
 */
export function resolveAiApiKey(env: NodeJS.ProcessEnv = process.env): string {
  return (env.AI_API_KEY ?? env.OPENAI_API_KEY ?? '').trim();
}

export function resolveAiModel(env: NodeJS.ProcessEnv = process.env): string | null {
  const model = (env.AI_MODEL ?? env.OPENAI_MODEL ?? '').trim();
  return model || null;
}

export function resolveAiEmbeddingModel(env: NodeJS.ProcessEnv = process.env): string | null {
  const model = (env.AI_EMBEDDING_MODEL ?? env.OPENAI_EMBEDDING_MODEL ?? '').trim();
  return model || null;
}

const numberFromEnv = (env: NodeJS.ProcessEnv, key: string, fallback: number, min: number, max: number) => {
  const value = Number(env[key]);
  return Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : fallback;
};

const costFromEnv = (env: NodeJS.ProcessEnv, key: string) => {
  const value = Number(env[key]);
  return Number.isFinite(value) && value >= 0 ? value : 0;
};

function providerName(env: NodeJS.ProcessEnv): AiProviderName {
  const value = (env.AI_PROVIDER ?? '').trim().toLowerCase();
  if (value === 'openai' || value === 'anthropic' || value === 'custom') return value;
  // Deployment secret stores commonly provide only the conventional OpenAI
  // aliases. Infer the adapter only when both key and model are present.
  return resolveAiApiKey(env) && resolveAiModel(env) ? 'openai' : 'none';
}

function capabilities(streaming: boolean) {
  return { streaming, structuredOutputs: streaming, groundedRetrieval: true as const, citations: true as const, documentAnalysis: false as const };
}

/** Configuration boundary for server-side model adapters. */
export function getAiProviderStatus(env: NodeJS.ProcessEnv = process.env): AiProviderStatus {
  const provider = providerName(env);
  const apiKey = resolveAiApiKey(env);
  const model = resolveAiModel(env);
  if (provider === 'none') {
    return { state: 'unconfigured', configured: false, provider, model: null, liveInvocation: false, capabilities: capabilities(false), message: 'No external AI provider is configured. Guided responses use published workspace records only.' };
  }
  if (!apiKey || !model) {
    return { state: 'unconfigured', configured: false, provider, model, liveInvocation: false, capabilities: capabilities(false), message: 'AI provider configuration is incomplete. Set a server-side key and model before enabling live calls.' };
  }
  if (provider !== 'openai') {
    return { state: 'adapter_pending', configured: false, provider, model, liveInvocation: false, capabilities: capabilities(false), message: 'Credentials were detected, but this provider has no enabled adapter. Guided responses remain the safe fallback.' };
  }
  return { state: 'configured', configured: true, provider, model, liveInvocation: true, capabilities: capabilities(true), message: 'OpenAI Responses streaming and structured output are configured server-side. Responses still require source-grounded context and may be uncertain.' };
}

function retryAfterMs(headers: Headers): number | null {
  const value = headers.get('retry-after')?.trim();
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(60_000, Math.round(seconds * 1000));
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? Math.min(60_000, Math.max(0, timestamp - Date.now())) : null;
}

function asProviderError(status: number, code: string | null, retryAfter: number | null): AiProviderError {
  if (status === 401 || status === 403) return new AiProviderError('The configured AI provider rejected the server credentials.', 502, 'AI_PROVIDER_AUTH_FAILED');
  if (status === 429) return new AiProviderError('The AI provider rate limit was reached. Please try again shortly.', 429, 'AI_PROVIDER_RATE_LIMITED', true, retryAfter);
  if (status === 408) return new AiProviderError('The AI provider request timed out.', 504, 'AI_PROVIDER_TIMEOUT', true, retryAfter);
  if (status >= 500) return new AiProviderError('The AI provider is temporarily unavailable.', 503, 'AI_PROVIDER_UNAVAILABLE', true, retryAfter);
  return new AiProviderError('The AI provider rejected the request.', 502, code || 'AI_PROVIDER_ERROR');
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError' || error instanceof Error && error.name === 'AbortError';
}

async function responseErrorCode(response: Response): Promise<string | null> {
  try {
    const body = await response.clone().json() as { error?: { code?: string; type?: string } };
    return body.error?.code ?? body.error?.type ?? null;
  } catch {
    return null;
  }
}

async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator<{ type: string; data: Record<string, unknown> }> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const emit = async function* (frame: string) {
    let type = 'message';
    const data: string[] = [];
    for (const line of frame.split('\n')) {
      if (line.startsWith('event:')) type = line.slice(6).trim();
      if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
    }
    const raw = data.join('\n');
    if (!raw || raw === '[DONE]') return;
    try {
      yield { type, data: JSON.parse(raw) as Record<string, unknown> };
    } catch {
      throw new AiProviderError('The AI provider returned an invalid streaming event.', 502, 'AI_PROVIDER_INVALID_EVENT');
    }
  };
  while (true) {
    const part = await reader.read();
    buffer += decoder.decode(part.value, { stream: !part.done }).replace(/\r\n/g, '\n');
    let boundary = buffer.indexOf('\n\n');
    while (boundary >= 0) {
      const frame = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      for await (const event of emit(frame)) yield event;
      boundary = buffer.indexOf('\n\n');
    }
    if (part.done) break;
  }
  if (buffer.trim()) for await (const event of emit(buffer)) yield event;
}

export class OpenAiResponsesProvider {
  readonly name = 'openai' as const;
  constructor(private readonly config: ProviderConfig, private readonly fetchImpl: FetchLike = fetch) {}

  private async request(messages: AiInputMessage[], signal: AbortSignal, responseFormat?: AiResponseFormat): Promise<Response> {
    let lastError: unknown = null;
    for (let attempt = 0; attempt <= this.config.maxRetries; attempt += 1) {
      const timeout = new AbortController();
      const timer = setTimeout(() => timeout.abort(), this.config.timeoutMs);
      const combined = AbortSignal.any([signal, timeout.signal]);
      try {
        const response = await this.fetchImpl(`${this.config.baseUrl}/responses`, {
          method: 'POST',
          headers: { authorization: `Bearer ${this.config.apiKey}`, 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ model: this.config.model, input: messages, stream: false, max_output_tokens: this.config.maxOutputTokens, ...(responseFormat ? { text: { format: { type: 'json_schema', name: responseFormat.name, schema: responseFormat.schema, strict: responseFormat.strict ?? true } } } : {}) }),
          signal: combined,
        });
        if (response.ok) return response;
        const error = asProviderError(response.status, await responseErrorCode(response), retryAfterMs(response.headers));
        if (!error.retryable || attempt >= this.config.maxRetries) throw error;
        await sleep(error.retryAfterMs ?? Math.min(1000 * (attempt + 1), 5000), { signal });
      } catch (error) {
        lastError = error;
        if (isAbort(error) || signal.aborted) {
          if (signal.aborted) throw new AiProviderError('AI generation was cancelled.', 499, 'AI_PROVIDER_CANCELLED');
          throw new AiProviderError('The AI provider request timed out.', 504, 'AI_PROVIDER_TIMEOUT', true);
        }
        if (error instanceof AiProviderError) throw error;
        if (attempt >= this.config.maxRetries) throw new AiProviderError('The AI provider could not be reached.', 503, 'AI_PROVIDER_NETWORK_ERROR', true);
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastError instanceof Error ? lastError : new AiProviderError('The AI provider request failed.', 503, 'AI_PROVIDER_ERROR');
  }

  async complete(messages: AiInputMessage[], signal: AbortSignal, responseFormat?: AiResponseFormat): Promise<AiCompletion> {
    const response = await this.request(messages, signal, responseFormat);
    const payload = await response.json() as { id?: string; output_text?: string; output?: Array<{ content?: Array<{ text?: string; type?: string }> }>; usage?: { input_tokens?: number; output_tokens?: number; total_tokens?: number } };
    const text = payload.output_text ?? payload.output?.flatMap(item => item.content ?? []).map(item => item.text ?? '').join('') ?? '';
    if (!text.trim()) throw new AiProviderError('The AI provider returned no output text.', 502, 'AI_PROVIDER_EMPTY_OUTPUT');
    return { text, usage: { inputTokens: payload.usage?.input_tokens ?? null, outputTokens: payload.usage?.output_tokens ?? null, totalTokens: payload.usage?.total_tokens ?? null, responseId: payload.id ?? null } };
  }

  /** Generate bounded embeddings without exposing provider credentials to callers. */
  async embed(input: string | string[], signal: AbortSignal): Promise<AiEmbedding[]> {
    const values = Array.isArray(input) ? input : [input];
    if (!values.length || values.length > 32 || values.some(value => typeof value !== 'string' || !value.trim() || value.length > 16_000)) {
      throw new AiProviderError('Embedding input is empty, too large or exceeds the batch limit.', 400, 'AI_EMBEDDING_INPUT_INVALID');
    }
    if (!this.config.embeddingModel) throw new AiProviderError('No embedding model is configured.', 503, 'AI_EMBEDDING_UNCONFIGURED');
    let lastError: unknown = null;
    for (let attempt = 0; attempt <= this.config.maxRetries; attempt += 1) {
      const timeout = new AbortController();
      const timer = setTimeout(() => timeout.abort(), this.config.timeoutMs);
      const combined = AbortSignal.any([signal, timeout.signal]);
      try {
        const response = await this.fetchImpl(`${this.config.baseUrl}/embeddings`, {
          method: 'POST',
          headers: { authorization: `Bearer ${this.config.apiKey}`, 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ model: this.config.embeddingModel, input: values }),
          signal: combined,
        });
        if (!response.ok) {
          const error = asProviderError(response.status, await responseErrorCode(response), retryAfterMs(response.headers));
          if (!error.retryable || attempt >= this.config.maxRetries) throw error;
          await sleep(error.retryAfterMs ?? Math.min(1000 * (attempt + 1), 5000), { signal });
          continue;
        }
        const payload = await response.json() as { model?: string; data?: Array<{ index?: number; embedding?: unknown }>; usage?: { prompt_tokens?: number; total_tokens?: number } };
        const rows = (payload.data ?? []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
        if (rows.length !== values.length || rows.some(row => !Array.isArray(row.embedding) || row.embedding.length === 0 || row.embedding.some(value => typeof value !== 'number' || !Number.isFinite(value)))) {
          throw new AiProviderError('The AI provider returned invalid embedding vectors.', 502, 'AI_EMBEDDING_INVALID_RESPONSE');
        }
        return rows.map(row => ({ vector: row.embedding as number[], model: payload.model ?? this.config.embeddingModel!, inputTokens: payload.usage?.prompt_tokens ?? null, totalTokens: payload.usage?.total_tokens ?? null }));
      } catch (error) {
        lastError = error;
        if (isAbort(error) || signal.aborted) {
          if (signal.aborted) throw new AiProviderError('AI embedding generation was cancelled.', 499, 'AI_EMBEDDING_CANCELLED');
          throw new AiProviderError('The AI embedding request timed out.', 504, 'AI_EMBEDDING_TIMEOUT', true);
        }
        if (error instanceof AiProviderError) throw error;
        if (attempt >= this.config.maxRetries) throw new AiProviderError('The AI embedding provider could not be reached.', 503, 'AI_EMBEDDING_NETWORK_ERROR', true);
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastError instanceof Error ? lastError : new AiProviderError('The AI embedding request failed.', 503, 'AI_EMBEDDING_ERROR');
  }

  async *stream(messages: AiInputMessage[], signal: AbortSignal): AsyncGenerator<AiStreamEvent> {
    let response: Response | null = null;
    let lastError: unknown = null;
    for (let attempt = 0; attempt <= this.config.maxRetries; attempt += 1) {
      const timeout = new AbortController();
      const timer = setTimeout(() => timeout.abort(), this.config.timeoutMs);
      const combined = AbortSignal.any([signal, timeout.signal]);
      try {
        response = await this.fetchImpl(`${this.config.baseUrl}/responses`, {
          method: 'POST',
          headers: { authorization: `Bearer ${this.config.apiKey}`, 'content-type': 'application/json', accept: 'text/event-stream' },
          body: JSON.stringify({ model: this.config.model, input: messages, stream: true, max_output_tokens: this.config.maxOutputTokens }),
          signal: combined,
        });
        if (!response.ok) {
          const error = asProviderError(response.status, await responseErrorCode(response), retryAfterMs(response.headers));
          if (!error.retryable || attempt >= this.config.maxRetries) throw error;
          await sleep(error.retryAfterMs ?? Math.min(1000 * (attempt + 1), 5000), { signal });
          continue;
        }
        if (!response.body) throw new AiProviderError('The AI provider returned no streaming body.', 502, 'AI_PROVIDER_EMPTY_STREAM');
        let completed = false;
        for await (const event of readSse(response.body)) {
          if (event.type === 'response.output_text.delta') {
            const delta = typeof event.data.delta === 'string' ? event.data.delta : '';
            if (delta) yield { type: 'delta', delta };
          } else if (event.type === 'response.completed') {
            const payload = (event.data.response ?? {}) as { id?: string; usage?: { input_tokens?: number; output_tokens?: number; total_tokens?: number } };
            completed = true;
            yield { type: 'completed', usage: { inputTokens: payload.usage?.input_tokens ?? null, outputTokens: payload.usage?.output_tokens ?? null, totalTokens: payload.usage?.total_tokens ?? null, responseId: payload.id ?? null } };
          } else if (event.type === 'error') {
            throw new AiProviderError('The AI provider returned a streaming error.', 502, 'AI_PROVIDER_STREAM_ERROR');
          }
        }
        if (!completed) throw new AiProviderError('The AI provider stream ended before completion.', 502, 'AI_PROVIDER_INCOMPLETE');
        return;
      } catch (error) {
        lastError = error;
        if (isAbort(error) || signal.aborted) {
          if (signal.aborted) throw new AiProviderError('AI generation was cancelled.', 499, 'AI_PROVIDER_CANCELLED');
          throw new AiProviderError('The AI provider request timed out.', 504, 'AI_PROVIDER_TIMEOUT', true);
        }
        if (error instanceof AiProviderError) throw error;
        if (attempt >= this.config.maxRetries) throw new AiProviderError('The AI provider could not be reached.', 503, 'AI_PROVIDER_NETWORK_ERROR', true);
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastError instanceof Error ? lastError : new AiProviderError('The AI provider request failed.', 503, 'AI_PROVIDER_ERROR');
  }
}

export function createAiProvider(env: NodeJS.ProcessEnv = process.env, fetchImpl: FetchLike = fetch): OpenAiResponsesProvider | null {
  const status = getAiProviderStatus(env);
  if (status.state !== 'configured' || status.provider !== 'openai' || !status.model) return null;
  return new OpenAiResponsesProvider({
    apiKey: resolveAiApiKey(env),
    model: status.model,
    embeddingModel: resolveAiEmbeddingModel(env),
    baseUrl: (env.AI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, ''),
    timeoutMs: numberFromEnv(env, 'AI_REQUEST_TIMEOUT_MS', 30_000, 1_000, 120_000),
    maxOutputTokens: numberFromEnv(env, 'AI_MAX_OUTPUT_TOKENS', 800, 64, 4_000),
    maxRetries: numberFromEnv(env, 'AI_MAX_RETRIES', 1, 0, 2),
    inputCostPer1k: costFromEnv(env, 'AI_INPUT_COST_PER_1K_USD'),
    outputCostPer1k: costFromEnv(env, 'AI_OUTPUT_COST_PER_1K_USD'),
  }, fetchImpl);
}

export function estimateAiCost(usage: AiUsage, env: NodeJS.ProcessEnv = process.env): number | null {
  if (usage.inputTokens === null && usage.outputTokens === null) return null;
  const input = costFromEnv(env, 'AI_INPUT_COST_PER_1K_USD');
  const output = costFromEnv(env, 'AI_OUTPUT_COST_PER_1K_USD');
  return (Number(usage.inputTokens ?? 0) / 1000) * input + (Number(usage.outputTokens ?? 0) / 1000) * output;
}
