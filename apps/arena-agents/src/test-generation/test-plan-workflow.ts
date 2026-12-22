import { createStep, createWorkflow } from '@mastra/core/workflows';
import {
  builtInCheckIds,
  DecoyBriefSchema,
  EnrichmentSchema,
  TargetContextSchema,
  TestCaseDraftSchema,
} from 'contracts';
import { z } from 'zod';
import { createAgentTestGenerator, type TestGenerator } from './test-generator';

export const PlanRequestSchema = z.object({
  context: TargetContextSchema,
  policies: z.array(
    z.object({
      id: z.number().int().positive(),
      rule: z.string().min(1),
      violationNote: z.string(),
    }),
  ),
  builtInChecks: z.array(z.enum(builtInCheckIds)),
  decoys: z.array(DecoyBriefSchema),
  enrichment: EnrichmentSchema,
});

export type PlanRequest = z.infer<typeof PlanRequestSchema>;

const GeneratedPlanSchema = z.object({ testCases: z.array(TestCaseDraftSchema) });
const ApprovedPlanSchema = GeneratedPlanSchema.extend({ approved: z.literal(true) });

type GeneratorResolver = (mastra: unknown) => TestGenerator;

export function createTestPlanWorkflow(resolveGenerator: GeneratorResolver) {
  const generateStep = createStep({
    id: 'generate-test-cases',
    inputSchema: PlanRequestSchema,
    outputSchema: GeneratedPlanSchema,
    execute: async ({ inputData, mastra }) => ({
      testCases: await resolveGenerator(mastra).generate(inputData),
    }),
  });

  const reviewStep = createStep({
    id: 'await-approval',
    inputSchema: GeneratedPlanSchema,
    outputSchema: ApprovedPlanSchema,
    resumeSchema: z.object({ approved: z.boolean() }),
    execute: async ({ inputData, resumeData, suspend }) => {
      if (!resumeData?.approved) {
        return await suspend({});
      }
      return { ...inputData, approved: true as const };
    },
  });

  return createWorkflow({
    id: 'test-plan',
    inputSchema: PlanRequestSchema,
    outputSchema: ApprovedPlanSchema,
  })
    .then(generateStep)
    .then(reviewStep)
    .commit();
}

export const testPlanWorkflow = createTestPlanWorkflow((mastra) =>
  createAgentTestGenerator(mastra as Parameters<typeof createAgentTestGenerator>[0]),
);

export interface PlanRunner {
  generate(request: PlanRequest): Promise<{ runId: string; testCases: unknown[] }>;
  approve(runId: string): Promise<void>;
}

export class RunNotAwaitingApprovalError extends Error {
  constructor(runId: string) {
    super(`Test plan run ${runId} is not waiting for approval`);
    this.name = 'RunNotAwaitingApprovalError';
  }
}

interface WorkflowSource {
  getWorkflow(name: 'testPlan'): typeof testPlanWorkflow;
}

export function createPlanRunner(mastra: WorkflowSource): PlanRunner {
  return {
    async generate(request) {
      const run = await mastra.getWorkflow('testPlan').createRun();
      const result = await run.start({ inputData: request });
      if (result.status === 'suspended') {
        const step = result.steps['generate-test-cases'];
        if (step?.status === 'success') {
          return { runId: run.runId, testCases: GeneratedPlanSchema.parse(step.output).testCases };
        }
      }
      if (result.status === 'failed') {
        throw result.error;
      }
      throw new Error(`Test plan generation ended with status ${result.status}`);
    },
    async approve(runId) {
      const workflow = mastra.getWorkflow('testPlan');
      const existing = await workflow.getWorkflowRunById(runId);
      if (existing?.status !== 'suspended') {
        throw new RunNotAwaitingApprovalError(runId);
      }
      const run = await workflow.createRun({ runId });
      const result = await run.resume({
        step: 'await-approval',
        resumeData: { approved: true },
      });
      if (result.status === 'failed') {
        throw result.error;
      }
      if (result.status !== 'success') {
        throw new Error(`Test plan approval ended with status ${result.status}`);
      }
    },
  };
}
