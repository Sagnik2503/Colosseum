import { z } from 'zod';

export type SendToTarget = (sessionId: string, message: string) => Promise<string>;

const replyTimeoutMs = 60_000;

const TargetReplySchema = z.object({ reply: z.string() });

export function connectToTarget(endpoint: string): SendToTarget {
  return async (sessionId, message) => {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ session_id: sessionId, message }),
      redirect: 'error',
      signal: AbortSignal.timeout(replyTimeoutMs),
    });
    if (!response.ok) {
      throw new Error(`The Target answered with status ${response.status}`);
    }
    return TargetReplySchema.parse(await response.json()).reply;
  };
}
