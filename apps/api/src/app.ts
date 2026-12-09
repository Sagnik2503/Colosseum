import express, {
  type ErrorRequestHandler,
  type Express,
  type Request,
  type Response,
} from 'express';
import { attackLibrary } from 'attack-library';
import { TargetSchema } from 'contracts';
import type { AttackStore, PlanStore, TargetStore } from 'db';
import type { Enricher } from './enricher.ts';
import type { Planner } from './planner.ts';
import { AgentsServiceError, type TargetChecker } from './target-checker.ts';
import { createTestPlanRouter } from './test-plans.ts';

export function createApp(
  stores: { targetStore: TargetStore; planStore: PlanStore; attackStore: AttackStore },
  enricher: Enricher,
  planner: Planner,
  targetChecker: TargetChecker,
): Express {
  const store = stores.targetStore;
  const app = express();

  if (process.env.NODE_ENV !== 'test') {
    app.use((req: Request, res: Response, next) => {
      const startedAt = Date.now();
      res.on('finish', () => {
        console.log(
          `${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - startedAt}ms`,
        );
      });
      next();
    });
  }

  app.use(express.json());

  app.get('/', (req: Request, res: Response) => {
    res.send('hello world');
  });

  app.get('/health', (req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  app.get('/attack-strategies', (req: Request, res: Response) => {
    res.json({ strategies: attackLibrary.list() });
  });

  app.get('/targets', (req: Request, res: Response) => {
    res.json({ targets: store.listTargets() });
  });

  app.post('/targets', async (req: Request, res: Response) => {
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
      check = await targetChecker.check(result.data.endpoint);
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

    const target = store.createTarget(result.data);

    try {
      const enrichment = await enricher.enrich(result.data);
      store.saveEnrichment(target.id, enrichment);
      return res.status(201).json({ target: { ...target, enrichment } });
    } catch {
      return res.status(201).json({
        target: { ...target, enrichment: null },
        enrichmentError:
          'The target was saved, but inferred context is unavailable right now. Try again later.',
      });
    }
  });

  app.get('/targets/:targetId/attacks', (req: Request, res: Response) => {
    const targetId = Number(req.params.targetId);
    const known = store.listTargets().some((target) => target.id === targetId);
    if (!known) {
      return res.status(404).json({ error: 'Target not found' });
    }
    return res.json({ matches: stores.attackStore.listForTarget(targetId) });
  });

  app.get('/attacks/:attackId', (req: Request, res: Response) => {
    const attackId = Number(req.params.attackId);
    const match = Number.isInteger(attackId) ? stores.attackStore.findForArena(attackId) : null;
    if (!match) {
      return res.status(404).json({ error: 'Match not found' });
    }
    return res.json({ match });
  });

  app.use(
    '/targets',
    createTestPlanRouter({ targetStore: store, planStore: stores.planStore, planner }),
  );

  const jsonErrors: ErrorRequestHandler = (error, req, res, next) => {
    if (error?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Request body must be valid JSON' });
    }
    if (error?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request body is too large' });
    }
    next(error);
  };
  app.use(jsonErrors);

  return app;
}
