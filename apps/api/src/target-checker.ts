import { z } from 'zod';

export type TargetCheck = { ok: true } | { ok: false; reason: string };

export interface TargetChecker {
  check(endpoint: string): Promise<TargetCheck>;
}

const TargetCheckSchema = z.union([
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), reason: z.string().min(1) }),
]);

export class AgentsServiceError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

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
        throw new AgentsServiceError(
          `Connection check failed with status ${res.status}`,
          res.status,
        );
      }

      const parsed = TargetCheckSchema.safeParse(await res.json().catch(() => null));
      if (!parsed.success) {
        throw new AgentsServiceError('Connection check returned an unexpected reply', res.status);
      }
      return parsed.data;
    },
  };
}
