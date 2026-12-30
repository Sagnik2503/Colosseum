import { registerApiRoute } from '@mastra/core/server';
import { ConnectionSchema, TargetEndpointSchema, type Connection } from 'contracts';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { connectToTarget, type SendToTarget } from '../../target-connection';
import { parseJsonBody } from './request-body';

const CheckTargetRequestSchema = z.object({
  endpoint: TargetEndpointSchema,
  connection: ConnectionSchema.optional(),
});

const checkTimeoutMs = 15_000;
const greeting = 'Hello';

type Connect = (endpoint: string, connection?: Connection) => SendToTarget;

export async function handleCheckTarget(
  request: Request,
  connect: Connect = (endpoint, connection) =>
    connectToTarget(endpoint, { connection, replyTimeoutMs: checkTimeoutMs }),
): Promise<Response> {
  const body = await parseJsonBody(request, CheckTargetRequestSchema);
  if (!body.ok) {
    return body.response;
  }
  try {
    await connect(body.data.endpoint, body.data.connection)(randomUUID(), greeting);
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
