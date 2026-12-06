import type { ZodType } from 'zod';

export const maxBodyBytes = 64 * 1024;

export type ParsedBody<T> = { ok: true; data: T } | { ok: false; response: Response };

function rejection(status: number, error: string): ParsedBody<never> {
  return {
    ok: false,
    response: Response.json({ error }, { status }),
  };
}

async function readTextWithin(request: Request, limit: number): Promise<string | null> {
  if (!request.body) {
    return '';
  }
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      return text + decoder.decode();
    }
    received += value.byteLength;
    if (received > limit) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

export async function parseJsonBody<T>(
  request: Request,
  schema: ZodType<T>,
  limit = maxBodyBytes,
): Promise<ParsedBody<T>> {
  const declaredLength = Number(request.headers.get('content-length') ?? 0);
  if (declaredLength > limit) {
    return rejection(413, 'Request body is too large');
  }

  const text = await readTextWithin(request, limit);
  if (text === null) {
    return rejection(413, 'Request body is too large');
  }

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return rejection(400, 'Request body must be valid JSON');
  }

  const result = schema.safeParse(json);
  if (!result.success) {
    return rejection(400, result.error.issues.map((issue) => issue.message).join('; '));
  }
  return { ok: true, data: result.data };
}
