import type { Response } from 'express';
import { AgentsServiceError } from '../agents-client.ts';

export function agentsFailure(res: Response, what: string, error: unknown) {
  if (error instanceof AgentsServiceError) {
    return res.status(502).json({
      error: `${what} because the agents service replied with an error (${error.message}).`,
      code: 'agents_service_error',
    });
  }
  return res.status(502).json({
    error: `${what} because the agents service is unreachable. Check that it is running, then try again.`,
    code: 'agents_service_unreachable',
  });
}
