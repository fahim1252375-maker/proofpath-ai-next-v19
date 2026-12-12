import { query } from '../../lib.js';
import { CLOUDFLARE_DAILY_FREE_NEURON_LIMIT, estimateCloudflareNeuronReservation } from './neuron-quota-policy.js';
import { AiProviderError, type AiInputMessage } from './provider.js';

export { CLOUDFLARE_DAILY_FREE_NEURON_LIMIT, CLOUDFLARE_FREE_MODEL, estimateCloudflareNeuronReservation } from './neuron-quota-policy.js';

export type AiNeuronReservation = { quotaDate: string; neurons: number };

export async function reserveCloudflareNeurons(messages: AiInputMessage[], maxOutputTokens: number, model: string, requestMultiplier = 1): Promise<AiNeuronReservation> {
  const neurons = estimateCloudflareNeuronReservation(messages, maxOutputTokens, model, requestMultiplier);
  const rows = await query<{ quota_date: string }>`
    INSERT INTO ai_daily_neuron_usage(quota_date,reserved_neurons,used_neurons)
    VALUES((now() AT TIME ZONE 'UTC')::date,${neurons},0)
    ON CONFLICT(quota_date) DO UPDATE SET
      reserved_neurons=ai_daily_neuron_usage.reserved_neurons+EXCLUDED.reserved_neurons,
      updated_at=now()
    WHERE ai_daily_neuron_usage.used_neurons+ai_daily_neuron_usage.reserved_neurons+EXCLUDED.reserved_neurons<=${CLOUDFLARE_DAILY_FREE_NEURON_LIMIT}
    RETURNING quota_date::text
  `;
  if (!rows.length) throw new AiProviderError('Today’s free AI allowance is reserved or used. Please try again after 00:00 UTC.', 429, 'AI_DAILY_QUOTA_EXHAUSTED');
  return { quotaDate: rows[0].quota_date, neurons };
}

/**
 * Exact provider usage replaces the estimate. If the provider gives no neuron
 * count after a possibly billed request, retain the reservation until reset.
 */
export async function settleCloudflareNeurons(reservation: AiNeuronReservation, actualNeurons: number | null): Promise<void> {
  if (actualNeurons === null || !Number.isFinite(actualNeurons) || actualNeurons < 0) return;
  await query`
    UPDATE ai_daily_neuron_usage
    SET reserved_neurons=greatest(reserved_neurons-${reservation.neurons},0),
        used_neurons=used_neurons+${actualNeurons},
        updated_at=now()
    WHERE quota_date=${reservation.quotaDate}::date
  `;
}

/** Release only when the provider confirmed that no inference was billed. */
export async function releaseCloudflareNeurons(reservation: AiNeuronReservation): Promise<void> {
  await query`
    UPDATE ai_daily_neuron_usage
    SET reserved_neurons=greatest(reserved_neurons-${reservation.neurons},0),updated_at=now()
    WHERE quota_date=${reservation.quotaDate}::date
  `;
}
