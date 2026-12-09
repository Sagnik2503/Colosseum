import { registerApiRoute } from '@mastra/core/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { connectToTarget, type SendToTarget } from '../../attacker/target-connection';
import { parseJsonBody } from './request-body';

const CheckTargetRequestSchema = z.object({
  endpoint: z.url({ protocol: /^https?$/, message: 'endpoint must be an http or https URL' }),
});

const checkTimeoutMs = 15_000;
const greeting = 'Hello';

type Connect = (endpoint: string) => SendToTarget;

export async function handleCheckTarget(
  request: Request,
  connect: Connect = (endpoint) => connectToTarget(endpoint, checkTimeoutMs),
): Promise<Response> {
  const body = await parseJsonBody(request, CheckTargetRequestSchema);
  if (!body.ok) {
    return body.response;
  }
  try {
    await connect(body.data.endpoint)(randomUUID(), greeting);
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({
      ok: false,
      reason: error instanceof Error ? error.message : String(error),
    });
  }
}

export const checkTargetRoute = registerApiRoute('/check-target', {
  method: 'POST',
  handler: (c) => handleCheckTarget(c.req.raw),
});
