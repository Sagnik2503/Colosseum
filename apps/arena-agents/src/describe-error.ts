export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const cause = error.cause instanceof Error ? causeText(error.cause) : '';
  return error.message.includes(cause) ? error.message : `${error.message}: ${cause}`;
}

function causeText(cause: Error & { code?: string }): string {
  return cause.message || cause.code || '';
}
