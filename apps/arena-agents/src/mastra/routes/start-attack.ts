import { registerApiRoute } from '@mastra/core/server';
import { TestCaseSchema } from 'contracts';
import { createDatabase } from 'db';
import { z } from 'zod';
import { createAttackStarter, type AttackStarter } from '../../attacker/start-attack';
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

let liveStarter: AttackStarter | null = null;

function sharedDatabaseStarter(): AttackStarter {
  liveStarter ??= createAttackStarter({
    recorder: createDatabase({ path: process.env.DATABASE_PATH }).attackStore,
  });
  return liveStarter;
}

export const startAttackRoute = registerApiRoute('/attacks/start', {
  method: 'POST',
  handler: (c) => handleStartAttack(c.req.raw, sharedDatabaseStarter()),
});
