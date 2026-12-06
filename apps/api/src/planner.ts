import {
  TestCaseDraftSchema,
  type Enrichment,
  type TargetContext,
  type TestCaseDraft,
} from 'contracts';
import type { SavedPolicy } from 'db';
import { z } from 'zod';

export interface PlanRequest {
  context: TargetContext;
  policies: SavedPolicy[];
  enrichment: Enrichment;
}

export interface PlanGeneration {
  runId: string;
  testCases: TestCaseDraft[];
}

export interface Planner {
  generate(request: PlanRequest): Promise<PlanGeneration>;
  approve(runId: string): Promise<void>;
}

const PlanGenerationSchema = z.object({
  runId: z.string().min(1),
  testCases: z.array(TestCaseDraftSchema),
});

const defaultTimeoutMs = 120_000;

export function createHttpPlanner(options: { baseUrl: string; timeoutMs?: number }): Planner {
  async function post(path: string, payload: unknown): Promise<Response> {
    const res = await fetch(`${options.baseUrl}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(options.timeoutMs ?? defaultTimeoutMs),
    });
    if (!res.ok) {
      throw new Error(`Test plan request to ${path} failed with status ${res.status}`);
    }
    return res;
  }

  return {
    async generate(request) {
      const res = await post('/test-plans/generate', request);
      return PlanGenerationSchema.parse(await res.json());
    },
    async approve(runId) {
      await post('/test-plans/approve', { runId });
    },
  };
}
