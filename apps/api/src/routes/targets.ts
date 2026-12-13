import { Router } from 'express';
import { TargetSchema } from 'contracts';
import type { TargetStore } from 'db';
import { AgentsServiceError, type AgentsClient } from '../agents-client.ts';

export function createTargetRouter(dependencies: {
  targetStore: TargetStore;
  agents: AgentsClient;
}): Router {
  const { targetStore, agents } = dependencies;
  const router = Router();

  router.get('/', (_req, res) => {
    res.json({ targets: targetStore.listTargets() });
  });

  router.post('/', async (req, res) => {
    const result = TargetSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        error: 'Invalid target',
        issues: result.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }

    let check;
    try {
      check = await agents.checkTarget(result.data.endpoint);
    } catch (error) {
      if (error instanceof AgentsServiceError) {
        return res.status(502).json({
          error: `The connection check could not run because the agents service replied with an error (${error.message}, status ${error.status}). Nothing was saved.`,
          code: 'agents_service_error',
        });
      }
      return res.status(502).json({
        error:
          'The connection check could not run because the agents service is unreachable. Check that it is running, then try again. Nothing was saved.',
        code: 'agents_service_unreachable',
      });
    }
    if (!check.ok) {
      return res.status(422).json({
        error: `The Endpoint failed the connection check: ${check.reason}. Nothing was saved.`,
        code: 'endpoint_check_failed',
      });
    }

    const target = targetStore.createTarget(result.data);
    try {
      const enrichment = await agents.enrich(result.data);
      targetStore.saveEnrichment(target.id, enrichment);
      return res.status(201).json({ target: { ...target, enrichment } });
    } catch {
      return res.status(201).json({
        target: { ...target, enrichment: null },
        enrichmentError:
          'The target was saved, but inferred context is unavailable right now. Try again later.',
      });
    }
  });

  return router;
}
