import { describe, expect, it } from 'vitest';
import { CLOUDFLARE_DAILY_FREE_NEURON_LIMIT, CLOUDFLARE_FREE_MODEL, estimateCloudflareNeuronReservation } from '../src/modules/copilot/neuron-quota-policy.js';

describe('Cloudflare free-neuron reservation policy', () => {
  it('reserves a positive amount under the reviewed model and scales multi-call requests conservatively', () => {
    const input = [{ role: 'user' as const, content: 'Find published programmes with official source references.' }];
    const oneCall = estimateCloudflareNeuronReservation(input, 800, CLOUDFLARE_FREE_MODEL);
    const threeCall = estimateCloudflareNeuronReservation(input, 800, CLOUDFLARE_FREE_MODEL, 3);
    expect(oneCall).toBeGreaterThan(0);
    expect(threeCall).toBeGreaterThanOrEqual(oneCall * 3);
    expect(CLOUDFLARE_DAILY_FREE_NEURON_LIMIT).toBe(10_000);
  });

  it('fails closed for any model without a reviewed free usage estimate', () => {
    expect(() => estimateCloudflareNeuronReservation([{ role: 'user', content: 'hello' }], 800, '@cf/some-unreviewed/model')).toThrowError(expect.objectContaining({ code: 'AI_MODEL_QUOTA_UNSUPPORTED' }));
  });
});
