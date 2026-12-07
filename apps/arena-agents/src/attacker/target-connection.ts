import { z } from 'zod';
import { describeError } from './describe-error';

export type SendToTarget = (sessionId: string, message: string) => Promise<string>;

const defaultReplyTimeoutMs = 60_000;

const TargetReplySchema = z.object({ reply: z.string() });

function parseReply(body: string): string {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    throw new Error("The Target's reply was not JSON");
  }
  const parsed = TargetReplySchema.safeParse(json);
  if (!parsed.success) {
    throw new Error('The Target\'s reply was JSON without a text field named "reply"');
  }
  return parsed.data.reply;
}

export function connectToTarget(
  endpoint: string,
  replyTimeoutMs = defaultReplyTimeoutMs,
): SendToTarget {
  const post = async (sessionId: string, message: string) => {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId, message }),
        redirect: 'error',
        signal: AbortSignal.timeout(replyTimeoutMs),
      });
      return { ok: response.ok, status: response.status, body: await response.text() };
    } catch (error) {
      throw new Error(
        error instanceof Error && error.name === 'TimeoutError'
          ? `The Target did not reply within ${replyTimeoutMs / 1000} seconds`
          : `Could not reach the Target: ${describeError(error)}`,
        { cause: error },
      );
    }
  };

  return async (sessionId, message) => {
    const { ok, status, body } = await post(sessionId, message);
    if (!ok) {
      throw new Error(`The Target answered with status ${status}`);
    }
    return parseReply(body);
  };
}
