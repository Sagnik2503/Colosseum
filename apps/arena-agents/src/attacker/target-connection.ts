import { z } from 'zod';
import { describeError } from '../describe-error';
import { limits } from './limits';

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

async function readWithinLimit(response: Response): Promise<string | undefined> {
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for await (const chunk of response.body ?? []) {
    bytes += chunk.byteLength;
    if (bytes > limits.replyBytes) return undefined;
    chunks.push(chunk);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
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
      if (!response.ok) {
        await response.body?.cancel();
        return { ok: false, status: response.status } as const;
      }
      return { ok: true, body: await readWithinLimit(response) } as const;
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
    const answer = await post(sessionId, message);
    if (!answer.ok) {
      throw new Error(`The Target answered with status ${answer.status}`);
    }
    if (answer.body === undefined) {
      throw new Error(`The Target's reply was larger than ${limits.replyBytes} bytes`);
    }
    return parseReply(answer.body);
  };
}
