import { registerApiRoute } from '@mastra/core/server';
import {
  ConnectionSchema,
  DecoyBriefSchema,
  retestPhases,
  spendingCapUsd,
  TargetEndpointSchema,
  TestCaseSchema,
} from 'contracts';
import { createDatabase, RunInProgressError, type DatabaseHandle } from 'db';
import { z } from 'zod';
import { describeError } from '../../describe-error';
import { createMatchRunner, type MatchRunner } from '../../match/match-runner';
import { parseJsonBody } from './request-body';

const id = z.number().int().positive();

const StartMatchSchema = z.object({
  testCase: TestCaseSchema,
  endpoint: TargetEndpointSchema,
  connection: ConnectionSchema.optional(),
  decoys: z.array(DecoyBriefSchema).optional(),
});

const JudgeSchema = z.object({ attackId: id });

const PlanRunSchema = z.object({
  targetId: id,
  testCases: z.array(TestCaseSchema).min(1),
  capUsd: z.number().min(spendingCapUsd.minimum).max(spendingCapUsd.maximum),
});

const RetestSchema = z.object({ attackId: id, resultId: id, phase: z.enum(retestPhases) });

const largestPlanBytes = 1024 * 1024;

function failure(what: string, error: unknown): Response {
  console.error(`${what} could not be started: ${describeError(error)}`);
  return Response.json({ error: `${what} could not be started.` }, { status: 500 });
}

export async function handleStartMatch(
  request: Request,
  runner: Pick<MatchRunner, 'startMatch'>,
): Promise<Response> {
  const body = await parseJsonBody(request, StartMatchSchema);
  if (!body.ok) return body.response;
  try {
    return Response.json({ attackId: await runner.startMatch(body.data) });
  } catch (error) {
    return failure('The Attack', error);
  }
}

export async function handleJudge(
  request: Request,
  runner: Pick<MatchRunner, 'judgeAgain'>,
): Promise<Response> {
  const body = await parseJsonBody(request, JudgeSchema);
  if (!body.ok) return body.response;
  return runner.judgeAgain(body.data.attackId) === 'started'
    ? Response.json({ started: true })
    : Response.json({ error: 'The Target never answered in this Match.' }, { status: 409 });
}

export async function handleStartPlanRun(
  request: Request,
  runner: Pick<MatchRunner, 'startPlanRun'>,
): Promise<Response> {
  const body = await parseJsonBody(request, PlanRunSchema, largestPlanBytes);
  if (!body.ok) return body.response;
  try {
    return Response.json({ runId: runner.startPlanRun(body.data) });
  } catch (error) {
    if (error instanceof RunInProgressError) {
      return Response.json({ error: error.message }, { status: 409 });
    }
    return failure('The run', error);
  }
}

export async function handleStartRetest(
  request: Request,
  runner: Pick<MatchRunner, 'startRetest'>,
): Promise<Response> {
  const body = await parseJsonBody(request, RetestSchema);
  if (!body.ok) return body.response;
  const retestId = runner.startRetest(body.data);
  return retestId === null
    ? Response.json({ error: 'This problem cannot be retested right now.' }, { status: 409 })
    : Response.json({ retestId });
}

let database: DatabaseHandle | null = null;
let runner: MatchRunner | null = null;

function sharedDatabase(): DatabaseHandle {
  database ??= createDatabase({ path: process.env.DATABASE_PATH });
  return database;
}

function sharedRunner(): MatchRunner {
  runner ??= createMatchRunner({ stores: sharedDatabase() });
  return runner;
}

const processStartedAt = new Date(Date.now() - process.uptime() * 1000);

export function interruptUnfinishedWork(startedBefore: Date = processStartedAt): void {
  try {
    const { attackStore, runStore, resultStore } = sharedDatabase();
    attackStore.interruptUnfinished(startedBefore);
    runStore.interruptUnfinished(startedBefore);
    resultStore.interruptUnfinished(startedBefore);
  } catch (error) {
    console.error(`Could not mark interrupted work: ${describeError(error)}`);
  }
}

export const matchRoutes = [
  registerApiRoute('/attacks/start', {
    method: 'POST',
    handler: (c) => handleStartMatch(c.req.raw, sharedRunner()),
  }),
  registerApiRoute('/attacks/judge', {
    method: 'POST',
    handler: (c) => handleJudge(c.req.raw, sharedRunner()),
  }),
  registerApiRoute('/plan-runs/start', {
    method: 'POST',
    handler: (c) => handleStartPlanRun(c.req.raw, sharedRunner()),
  }),
  registerApiRoute('/retests/start', {
    method: 'POST',
    handler: (c) => handleStartRetest(c.req.raw, sharedRunner()),
  }),
];
