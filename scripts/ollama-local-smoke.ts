import { createAiProvider, getAiProviderStatus } from '../server/src/modules/copilot/provider.js';

const model = (process.env.AI_MODEL ?? '').trim();
if (!model) throw new Error('Set AI_MODEL to a model that is already installed in local Ollama. This script never downloads a model.');

const env: NodeJS.ProcessEnv = {
  AI_PROVIDER: 'ollama',
  AI_MODEL: model,
  AI_REQUEST_TIMEOUT_MS: process.env.AI_REQUEST_TIMEOUT_MS ?? '120000',
  AI_MAX_OUTPUT_TOKENS: process.env.AI_MAX_OUTPUT_TOKENS ?? '256',
  AI_MAX_RETRIES: process.env.AI_MAX_RETRIES ?? '0',
};
const status = getAiProviderStatus(env);
const provider = createAiProvider(env);
if (!provider || !status.liveInvocation) throw new Error('Local Ollama is not configured for this model.');

const startedAt = performance.now();
const response = await provider.complete([
  { role: 'developer', content: 'This is a deterministic smoke check. Return only the exact requested text; do not include analysis or a preamble.' },
  { role: 'user', content: 'Reply exactly: local inference verified' },
], new AbortController().signal);

if (response.text.trim() !== 'local inference verified') {
  throw new Error('Local Ollama returned a response that did not satisfy the smoke check.');
}

process.stdout.write(`${JSON.stringify({ provider: provider.name, model, endpoint: '127.0.0.1 loopback', verified: true, elapsedMs: Math.round(performance.now() - startedAt), outputTokens: response.usage.outputTokens })}\n`);
