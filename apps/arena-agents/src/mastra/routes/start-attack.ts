import { registerApiRoute } from '@mastra/core/server';
import { TestCaseSchema } from 'contracts';
import { createDatabase, type DatabaseHandle } from 'db';
import { z } from 'zod';
import { createAttackStarter, type AttackStarter } from '../../attacker/start-attack';
import { describeError } from '../../attacker/describe-error';
import { parseJsonBody } from './request-body';

const StartAttackRequestSchema = z.object({
  testCase: TestCaseSchema,
  endpoint: z.url({ protocol: /^https?$/, message: 'endpoint must be an http or https URL' }),
});

export async function handleStartAttack(
  request: Request,
  startAttack: AttackStarter,
): Promise<Response> {
  const body = await parseJsonBody(request, StartAttackRequestSchema);
  if (!body.ok) {
    return body.response;
  }
  try {
    return Response.json({ attackId: await startAttack(body.data) });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}

let liveDatabase: DatabaseHandle | null = null;
let liveStarter: AttackStarter | null = null;

function sharedDatabase(): DatabaseHandle {
  liveDatabase ??= createDatabase({ path: process.env.DATABASE_PATH });
  return liveDatabase;
}

function sharedDatabaseStarter(): AttackStarter {
  liveStarter ??= createAttackStarter({ recorder: sharedDatabase().attackStore });
  return liveStarter;
}

export function interruptUnfinishedMatches(): number {
  try {
    return sharedDatabase().attackStore.interruptUnfinished();
  } catch (error) {
    console.error(`Could not interrupt unfinished Matches: ${describeError(error)}`);
    return 0;
  }
}

export const startAttackRoute = registerApiRoute('/attacks/start', {
  method: 'POST',
  handler: (c) => handleStartAttack(c.req.raw, sharedDatabaseStarter()),
});
