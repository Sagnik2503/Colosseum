import { z } from 'zod';

export type TargetCheck = { ok: true } | { ok: false; reason: string };

export interface TargetChecker {
  check(endpoint: string): Promise<TargetCheck>;
}

const TargetCheckSchema = z.union([
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), reason: z.string().min(1) }),
]);

const defaultTimeoutMs = 30_000;

export function createHttpTargetChecker(options: {
  url: string;
  timeoutMs?: number;
}): TargetChecker {
  return {
    async check(endpoint) {
      const res = await fetch(options.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ endpoint }),
        signal: AbortSignal.timeout(options.timeoutMs ?? defaultTimeoutMs),
      });

      if (!res.ok) {
        throw new Error(`Connection check failed with status ${res.status}`);
      }

      return TargetCheckSchema.parse(await res.json());
    },
  };
}
