import { EnrichmentSchema, type Enrichment, type Target } from 'contracts';

export interface Enricher {
  enrich(target: Target): Promise<Enrichment>;
}

const defaultTimeoutMs = 15_000;

export function createHttpEnricher(options: { url: string; timeoutMs?: number }): Enricher {
  return {
    async enrich(target) {
      const res = await fetch(options.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ target }),
        signal: AbortSignal.timeout(options.timeoutMs ?? defaultTimeoutMs),
      });

      if (!res.ok) {
        throw new Error(`Enrichment request failed with status ${res.status}`);
      }

      return EnrichmentSchema.parse(await res.json());
    },
  };
}
