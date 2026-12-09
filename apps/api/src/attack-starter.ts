import type { TestCase } from 'contracts';
import { z } from 'zod';
import { AgentsServiceError } from './target-checker.ts';

export interface AttackStartRequest {
  testCase: TestCase;
  endpoint: string;
}

export interface AttackStarter {
  start(request: AttackStartRequest): Promise<{ attackId: number }>;
}

const AttackStartedSchema = z.object({ attackId: z.number().int().positive() });

const defaultTimeoutMs = 30_000;

export function createHttpAttackStarter(options: {
  url: string;
  timeoutMs?: number;
}): AttackStarter {
  return {
    async start(request) {
      const res = await fetch(options.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(options.timeoutMs ?? defaultTimeoutMs),
      });

      if (!res.ok) {
        throw new AgentsServiceError(
          `Starting the Attack failed with status ${res.status}`,
          res.status,
        );
      }

      const parsed = AttackStartedSchema.safeParse(await res.json().catch(() => null));
      if (!parsed.success) {
        throw new AgentsServiceError(
          'Starting the Attack returned an unexpected reply',
          res.status,
        );
      }
      return parsed.data;
    },
  };
}
