import type { ZodType } from 'zod';

export const maxBodyBytes = 64 * 1024;

export type ParsedBody<T> = { ok: true; data: T } | { ok: false; response: Response };

function rejection(status: number, error: string): ParsedBody<never> {
  return {
    ok: false,
    response: Response.json({ error }, { status }),
  };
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

  const text = await request.text();
  if (new TextEncoder().encode(text).length > limit) {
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
