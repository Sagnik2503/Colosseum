import {
  EnrichmentSchema,
  TestCaseDraftSchema,
  type BuiltInCheckId,
  type DecoyBrief,
  type Enrichment,
  type RetestPhase,
  type Target,
  type TargetContext,
  type TestCase,
  type TestCaseDraft,
} from 'contracts';
import type { Reach, SavedPolicy } from 'db';
import { z } from 'zod';

export type TargetCheck = { ok: true } | { ok: false; reason: string };

export interface PlanRequest {
  context: TargetContext;
  policies: SavedPolicy[];
  builtInChecks: BuiltInCheckId[];
  decoys: DecoyBrief[];
  enrichment: Enrichment;
}

export interface PlanGeneration {
  runId: string;
  testCases: TestCaseDraft[];
}

export interface AttackStartRequest extends Reach {
  testCase: TestCase;
  decoys: DecoyBrief[];
}

export interface PlanRunStartRequest {
  targetId: number;
  testCases: TestCase[];
  capUsd: number;
}

export interface RetestStartRequest {
  attackId: number;
  resultId: number;
  phase: RetestPhase;
}

export interface AgentsClient {
  checkTarget(reach: Reach): Promise<TargetCheck>;
  enrich(target: Pick<Target, 'endpoint' | 'context'>): Promise<Enrichment>;
  generatePlan(request: PlanRequest): Promise<PlanGeneration>;
  approvePlan(runId: string): Promise<void>;
  startAttack(request: AttackStartRequest): Promise<{ attackId: number }>;
  judgeAttack(attackId: number): Promise<void>;
  startPlanRun(request: PlanRunStartRequest): Promise<{ runId: number }>;
  startRetest(request: RetestStartRequest): Promise<{ retestId: number }>;
}

export class AgentsServiceError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const TargetCheckSchema = z.union([
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), reason: z.string().min(1) }),
]);

const PlanGenerationSchema = z.object({
  runId: z.string().min(1),
  testCases: z.array(TestCaseDraftSchema),
});

const AttackStartedSchema = z.object({ attackId: z.number().int().positive() });

const RunStartedSchema = z.object({ runId: z.number().int().positive() });
const RetestStartedSchema = z.object({ retestId: z.number().int().positive() });

const timeoutsMs = {
  checkTarget: 30_000,
  enrich: 45_000,
  generatePlan: 120_000,
  approvePlan: 120_000,
  startAttack: 30_000,
  judgeAttack: 30_000,
  startPlanRun: 30_000,
  startRetest: 30_000,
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
      throw new AgentsServiceError(`${path} failed with status ${res.status}`, res.status);
    }
    const parsed = schema.safeParse(await res.json().catch(() => null));
    if (!parsed.success) {
      throw new AgentsServiceError(`${path} returned an unexpected reply`, res.status);
    }
    return parsed.data;
  }

  return {
    checkTarget: (reach) => call('checkTarget', '/check-target', reach, TargetCheckSchema),
    enrich: ({ endpoint, context }) =>
      call('enrich', '/enrich', { target: { endpoint, context } }, EnrichmentSchema),
    generatePlan: (request) =>
      call('generatePlan', '/test-plans/generate', request, PlanGenerationSchema),
    approvePlan: async (runId) => {
      await call('approvePlan', '/test-plans/approve', { runId }, z.unknown());
    },
    startAttack: (request) => call('startAttack', '/attacks/start', request, AttackStartedSchema),
    judgeAttack: async (attackId) => {
      await call('judgeAttack', '/attacks/judge', { attackId }, z.unknown());
    },
    startPlanRun: (request) => call('startPlanRun', '/plan-runs/start', request, RunStartedSchema),
    startRetest: (request) => call('startRetest', '/retests/start', request, RetestStartedSchema),
  };
}
