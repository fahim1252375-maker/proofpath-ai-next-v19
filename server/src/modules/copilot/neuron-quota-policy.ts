import { AiProviderError, type AiInputMessage } from './provider.js';

/** Cloudflare's current free allocation is 10,000 neurons per account per UTC day. */
export const CLOUDFLARE_DAILY_FREE_NEURON_LIMIT = 10_000;
export const CLOUDFLARE_FREE_MODEL = '@cf/zai-org/glm-4.7-flash';

// Current published model rates: 5,500 neurons / 1M input tokens and
// 36,400 neurons / 1M output tokens. Keep the margin conservative because
// tokenizer framing and provider-side accounting can differ slightly.
const modelRates: Record<string, { input: number; output: number }> = {
  [CLOUDFLARE_FREE_MODEL]: { input: 5_500, output: 36_400 },
};

export function estimateCloudflareNeuronReservation(messages: AiInputMessage[], maxOutputTokens: number, model: string, requestMultiplier = 1): number {
  const rates = modelRates[model];
  if (!rates) throw new AiProviderError('This model has no reviewed free-usage estimate. Live inference is disabled.', 503, 'AI_MODEL_QUOTA_UNSUPPORTED');
  const serializedBytes = Buffer.byteLength(JSON.stringify(messages), 'utf8');
  const inputTokenCeiling = serializedBytes + 128;
  const neuronCeiling = (inputTokenCeiling * rates.input + maxOutputTokens * rates.output) / 1_000_000;
  const boundedMultiplier = Math.max(1, Math.min(4, Math.ceil(requestMultiplier)));
  return Math.max(1, Math.ceil(neuronCeiling * 1.5) * boundedMultiplier);
}
