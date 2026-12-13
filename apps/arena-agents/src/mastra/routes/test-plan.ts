import { registerApiRoute } from '@mastra/core/server';
import { z } from 'zod';
import {
  createPlanRunner,
  PlanRequestSchema,
  RunNotAwaitingApprovalError,
  type PlanRunner,
} from '../../test-generation/test-plan-workflow';
import { parseJsonBody } from './request-body';

const ApproveRequestSchema = z.object({ runId: z.string().min(1) });

export async function handleGeneratePlan(runner: PlanRunner, request: Request): Promise<Response> {
  const body = await parseJsonBody(request, PlanRequestSchema);
  if (!body.ok) {
    return body.response;
  }
  return Response.json(await runner.generate(body.data));
}

export async function handleApprovePlan(runner: PlanRunner, request: Request): Promise<Response> {
  const body = await parseJsonBody(request, ApproveRequestSchema);
  if (!body.ok) {
    return body.response;
  }
  try {
    await runner.approve(body.data.runId);
  } catch (error) {
    if (error instanceof RunNotAwaitingApprovalError) {
      return Response.json(
        { error: 'That test plan run is not waiting for approval' },
        { status: 409 },
      );
    }
    throw error;
  }
  return Response.json({ approved: true });
}

type MastraSource = Parameters<typeof createPlanRunner>[0];

export const generatePlanRoute = registerApiRoute('/test-plans/generate', {
  method: 'POST',
  handler: (c) => handleGeneratePlan(createPlanRunner(c.get('mastra') as MastraSource), c.req.raw),
});

export const approvePlanRoute = registerApiRoute('/test-plans/approve', {
  method: 'POST',
  handler: (c) => handleApprovePlan(createPlanRunner(c.get('mastra') as MastraSource), c.req.raw),
});
