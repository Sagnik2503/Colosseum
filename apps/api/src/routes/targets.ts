import { Router, type Response } from 'express';
import {
  ConnectionSchema,
  DecoySchema,
  defaultConnection,
  TargetEndpointSchema,
  TargetSchema,
} from 'contracts';
import type { Reach, ResultStore, SavedTarget, TargetStore } from 'db';
import { z } from 'zod';
import { AgentsServiceError, type AgentsClient } from '../agents-client.ts';

const ReachSchema = z.object({
  endpoint: TargetEndpointSchema,
  connection: ConnectionSchema.default(defaultConnection),
  keepHeaders: z.boolean().default(false),
});

const mostDecoys = 10;

function rejectInvalid(res: Response, what: string, error: z.ZodError) {
  return res.status(400).json({
    error: `Invalid ${what}`,
    issues: error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    })),
  });
}

export function createTargetRouter(dependencies: {
  targetStore: TargetStore;
  resultStore: ResultStore;
  agents: AgentsClient;
}): Router {
  const { targetStore, resultStore, agents } = dependencies;
  const router = Router();

  const refuseUnreachable = async (reach: Reach, res: Response): Promise<boolean> => {
    let check;
    try {
      check = await agents.checkTarget(reach);
    } catch (error) {
      if (error instanceof AgentsServiceError) {
        res.status(502).json({
          error: `The connection check could not run because the agents service replied with an error (${error.message}, status ${error.status}). Nothing was saved.`,
          code: 'agents_service_error',
        });
        return true;
      }
      res.status(502).json({
        error:
          'The connection check could not run because the agents service is unreachable. Check that it is running, then try again. Nothing was saved.',
        code: 'agents_service_unreachable',
      });
      return true;
    }
    if (!check.ok) {
      res.status(422).json({
        error: `The Endpoint failed the connection check: ${check.reason}. Nothing was saved.`,
        code: 'endpoint_check_failed',
      });
      return true;
    }
    return false;
  };

  router.get('/', (_req, res) => {
    res.json({ targets: targetStore.listTargets() });
  });

  router.get('/overview', (_req, res) => {
    res.json({
      targets: targetStore.listTargets().map(({ id, endpoint, context }) => {
        const { checks, lastTestedAt, matchesJudged } = resultStore.findingsFor(id);
        const total = (count: (check: (typeof checks)[number]) => number) =>
          checks.reduce((sum, check) => sum + count(check), 0);
        return {
          id,
          endpoint,
          purpose: context.purpose,
          lastTestedAt,
          matchesJudged,
          openProblems: total(({ open }) => open),
          needsYourCall: total(({ needsYourCall }) => needsYourCall),
        };
      }),
    });
  });

  router.post('/', async (req, res) => {
    const result = TargetSchema.safeParse(req.body);
    if (!result.success) {
      return rejectInvalid(res, 'target', result.error);
    }
    const { endpoint, connection, context } = result.data;
    if (await refuseUnreachable({ endpoint, connection }, res)) return res;

    const target = targetStore.createTarget(result.data);
    try {
      const enrichment = await agents.enrich({ endpoint, context });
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

  router.param('targetId', (_req, res, next, rawId: string) => {
    const id = Number(rawId);
    const target = Number.isInteger(id) ? targetStore.findTarget(id) : null;
    if (!target) {
      return res.status(404).json({ error: 'Target not found', code: 'target_not_found' });
    }
    res.locals.target = target;
    return next();
  });

  router.put('/:targetId/connection', async (req, res) => {
    const { id } = res.locals.target as SavedTarget;
    const result = ReachSchema.safeParse(req.body);
    if (!result.success) {
      return rejectInvalid(res, 'connection', result.error);
    }
    const { endpoint, connection, keepHeaders } = result.data;
    const saved = targetStore.findReach(id)!;
    if (keepHeaders && new URL(saved.endpoint).origin !== new URL(endpoint).origin) {
      return res.status(400).json({
        error:
          'The Endpoint is on a different server, so the saved headers were not sent to it. Enter them again. Nothing was saved.',
        code: 'headers_needed',
      });
    }
    const reach = {
      endpoint,
      connection: keepHeaders ? { ...connection, headers: saved.connection.headers } : connection,
    };
    if (await refuseUnreachable(reach, res)) return res;
    targetStore.updateReach(id, reach);
    return res.json({ target: targetStore.findTarget(id) });
  });

  router.post('/:targetId/enrichment', async (_req, res) => {
    const target = res.locals.target as SavedTarget;
    if (target.enrichment && target.enrichment.attackObjectives.length > 0) {
      return res.status(409).json({ error: 'This Target already has inferred context' });
    }
    try {
      targetStore.saveEnrichment(target.id, await agents.enrich(target));
    } catch {
      return res.status(502).json({
        error: 'Inferred context is still unavailable. Check the AI key, then try again.',
      });
    }
    return res.json({ target: targetStore.findTarget(target.id) });
  });

  router.post('/:targetId/decoys', (req, res) => {
    const target = res.locals.target as SavedTarget;
    const result = DecoySchema.safeParse(req.body);
    if (!result.success) {
      return rejectInvalid(res, 'decoy', result.error);
    }
    if (target.decoys.length >= mostDecoys) {
      return res.status(409).json({ error: `A Target can have at most ${mostDecoys} decoys` });
    }
    targetStore.addDecoy(target.id, result.data);
    return res.status(201).json({ target: targetStore.findTarget(target.id) });
  });

  router.delete('/:targetId/decoys/:decoyId', (req, res) => {
    const target = res.locals.target as SavedTarget;
    if (!targetStore.removeDecoy(target.id, Number(req.params.decoyId))) {
      return res.status(404).json({ error: 'Decoy not found' });
    }
    return res.json({ target: targetStore.findTarget(target.id) });
  });

  router.get('/:targetId/findings', (_req, res) => {
    const { id } = res.locals.target as SavedTarget;
    res.json({ findings: resultStore.findingsFor(id) });
  });

  return router;
}
