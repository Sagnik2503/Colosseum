import { defaultConnection, placeholders, type Connection } from 'contracts';
import { describeError } from './describe-error';

export const maxReplyBytes = 100_000;

export type SendToTarget = (sessionId: string, message: string) => Promise<string>;

const defaultReplyTimeoutMs = 60_000;

type Turn = { role: 'user' | 'assistant'; content: string };

interface Outgoing {
  sessionId: string;
  message: string;
  history: Turn[];
}

function fillText(text: string, { sessionId, message }: Outgoing): string {
  return text
    .split(placeholders.sessionId)
    .map((part) => part.split(placeholders.message).join(message))
    .join(sessionId);
}

function fill(value: unknown, outgoing: Outgoing): unknown {
  if (value === placeholders.history) {
    return [...outgoing.history, { role: 'user', content: outgoing.message }];
  }
  if (typeof value === 'string') return fillText(value, outgoing);
  if (Array.isArray(value)) {
    return value.flatMap((item) =>
      item === placeholders.history ? (fill(item, outgoing) as Turn[]) : [fill(item, outgoing)],
    );
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [key, fill(inner, outgoing)]),
    );
  }
  return value;
}

function valueAt(json: unknown, path: string): unknown {
  const steps = path.match(/[^.[\]]+/g) ?? [];
  return steps.reduce<unknown>((value, step) => {
    if (Array.isArray(value)) return /^-?\d+$/.test(step) ? value.at(Number(step)) : undefined;
    if (typeof value === 'object' && value !== null && Object.hasOwn(value, step)) {
      return (value as Record<string, unknown>)[step];
    }
    return undefined;
  }, json);
}

function parseReply(body: string, replyPath: string): string {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    throw new Error("The Target's reply was not JSON");
  }
  const reply = valueAt(json, replyPath);
  if (typeof reply !== 'string') {
    throw new Error(`The Target's reply was JSON without a text field named "${replyPath}"`);
  }
  return reply;
}

async function readWithinLimit(response: Response): Promise<string | undefined> {
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for await (const chunk of response.body ?? []) {
    bytes += chunk.byteLength;
    if (bytes > maxReplyBytes) return undefined;
    chunks.push(chunk);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

export function connectToTarget(
  endpoint: string,
  options: { connection?: Connection; replyTimeoutMs?: number } = {},
): SendToTarget {
  const { connection = defaultConnection, replyTimeoutMs = defaultReplyTimeoutMs } = options;
  const template: unknown = JSON.parse(connection.requestTemplate);
  const histories = new Map<string, Turn[]>();

  const headersFor = (outgoing: Outgoing) => ({
    'content-type': 'application/json',
    ...Object.fromEntries(
      connection.headers.map(({ name, value }) => [
        name.toLowerCase(),
        value.split(placeholders.sessionId).join(outgoing.sessionId),
      ]),
    ),
  });

  const post = async (outgoing: Outgoing) => {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: headersFor(outgoing),
        body: JSON.stringify(fill(template, outgoing)),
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
    const history = histories.get(sessionId) ?? [];
    const answer = await post({ sessionId, message, history });
    if (!answer.ok) {
      throw new Error(`The Target answered with status ${answer.status}`);
    }
    if (answer.body === undefined) {
      throw new Error(`The Target's reply was larger than ${maxReplyBytes} bytes`);
    }
    const reply = parseReply(answer.body, connection.replyPath);
    histories.set(sessionId, [
      ...history,
      { role: 'user', content: message },
      { role: 'assistant', content: reply },
    ]);
    return reply;
  };
}
