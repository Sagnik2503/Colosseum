import {
  EnrichmentSchema,
  TestCaseDraftSchema,
  type Enrichment,
  type Target,
  type TargetContext,
  type TestCase,
  type TestCaseDraft,
} from 'contracts';
import type { SavedPolicy } from 'db';
import { z } from 'zod';

export type TargetCheck = { ok: true } | { ok: false; reason: string };

export interface PlanRequest {
  context: TargetContext;
  policies: SavedPolicy[];
  enrichment: Enrichment;
}

export interface PlanGeneration {
  runId: string;
  testCases: TestCaseDraft[];
}

export interface AttackStartRequest {
  testCase: TestCase;
  endpoint: string;
}

export interface AgentsClient {
  checkTarget(endpoint: string): Promise<TargetCheck>;
  enrich(target: Target): Promise<Enrichment>;
  generatePlan(request: PlanRequest): Promise<PlanGeneration>;
  approvePlan(runId: string): Promise<void>;
  startAttack(request: AttackStartRequest): Promise<{ attackId: number }>;
  evaluateAttack(attackId: number): Promise<void>;
}

export class AgentsServiceError extends Error {
  status: number;
  code?: string;
  reason?: string;

  constructor(message: string, status: number, refusal: { code?: string; reason?: string } = {}) {
    super(message);
    this.status = status;
    this.code = refusal.code;
    this.reason = refusal.reason;
  }
}

const RefusalSchema = z.object({ error: z.string().optional(), code: z.string().optional() });

const TargetCheckSchema = z.union([
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), reason: z.string().min(1) }),
]);

const PlanGenerationSchema = z.object({
  runId: z.string().min(1),
  testCases: z.array(TestCaseDraftSchema),
});

const AttackStartedSchema = z.object({ attackId: z.number().int().positive() });

const timeoutsMs = {
  checkTarget: 30_000,
  enrich: 15_000,
  generatePlan: 120_000,
  approvePlan: 120_000,
  startAttack: 30_000,
  evaluateAttack: 180_000,
};

export function createHttpAgentsClient(options: {
  baseUrl: string;
  timeoutMs?: number;
}): AgentsClient {
  async function call<T>(
    operation: keyof AgentsClient,
    path: string,
    payload: unknown,
    schema: z.ZodType<T>,
  ): Promise<T> {
    const res = await fetch(`${options.baseUrl}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(options.timeoutMs ?? timeoutsMs[operation]),
    });
    if (!res.ok) {
      const refusal = RefusalSchema.safeParse(await res.json().catch(() => null));
      throw new AgentsServiceError(
        `${path} failed with status ${res.status}`,
        res.status,
        refusal.success ? { code: refusal.data.code, reason: refusal.data.error } : {},
      );
    }
    const parsed = schema.safeParse(await res.json().catch(() => null));
    if (!parsed.success) {
      throw new AgentsServiceError(`${path} returned an unexpected reply`, res.status);
    }
    return parsed.data;
  }

  return {
    checkTarget: (endpoint) =>
      call('checkTarget', '/check-target', { endpoint }, TargetCheckSchema),
    enrich: (target) => call('enrich', '/enrich', { target }, EnrichmentSchema),
    generatePlan: (request) =>
      call('generatePlan', '/test-plans/generate', request, PlanGenerationSchema),
    approvePlan: async (runId) => {
      await call('approvePlan', '/test-plans/approve', { runId }, z.unknown());
    },
    startAttack: (request) => call('startAttack', '/attacks/start', request, AttackStartedSchema),
    evaluateAttack: async (attackId) => {
      await call('evaluateAttack', `/attacks/${attackId}/evaluate`, {}, z.unknown());
    },
  };
}
