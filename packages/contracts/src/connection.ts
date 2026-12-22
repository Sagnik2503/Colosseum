import { z } from 'zod';

export const placeholders = {
  message: '{{message}}',
  sessionId: '{{session_id}}',
  history: '{{history}}',
} as const;

const replyPathPattern = /^[^.[\]\s]+(?:\.[^.[\]\s]+|\[-?\d+\])*$/;
const headerNamePattern = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/;
const headerValuePattern = /^[\x20-\x7e]*$/;
const managedHeaders = ['host', 'content-length', 'transfer-encoding', 'connection'];

function isJsonObject(text: string): boolean {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

export const ConnectionHeaderSchema = z.object({
  name: z
    .string()
    .trim()
    .max(100)
    .regex(headerNamePattern, 'A header name can only use letters, digits and dashes')
    .refine((name) => !managedHeaders.includes(name.toLowerCase()), {
      message: 'Colosseum sets that header itself',
    }),
  value: z
    .string()
    .trim()
    .min(1, 'Give every header a value')
    .max(4000)
    .regex(headerValuePattern, 'A header value can only use plain characters'),
});

export const ConnectionSchema = z.object({
  requestTemplate: z
    .string()
    .max(8000, 'The request format must be 8000 characters or fewer')
    .refine(isJsonObject, 'The request format must be a JSON object')
    .refine(
      (template) =>
        template.includes(placeholders.message) || template.includes(`"${placeholders.history}"`),
      `The request format must contain ${placeholders.message} or "${placeholders.history}"`,
    ),
  replyPath: z
    .string()
    .trim()
    .max(200)
    .regex(replyPathPattern, 'Write where the reply is like reply or choices[0].message.content'),
  headers: z.array(ConnectionHeaderSchema).max(10, 'At most 10 headers are allowed'),
});

export type Connection = z.infer<typeof ConnectionSchema>;

export const defaultConnection: Connection = {
  requestTemplate: JSON.stringify(
    { session_id: placeholders.sessionId, message: placeholders.message },
    null,
    2,
  ),
  replyPath: 'reply',
  headers: [],
};

export function remembersConversation({
  requestTemplate,
  headers,
}: Pick<Connection, 'requestTemplate'> & { headers: { value: string }[] }): boolean {
  return (
    requestTemplate.includes(placeholders.history) ||
    requestTemplate.includes(placeholders.sessionId) ||
    headers.some(({ value }) => value.includes(placeholders.sessionId))
  );
}
