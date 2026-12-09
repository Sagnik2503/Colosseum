import express, {
  type ErrorRequestHandler,
  type Express,
  type Request,
  type Response,
} from 'express';
import { attackLibrary } from 'attack-library';
import { TargetSchema } from 'contracts';
import type { AttackStore, PlanStore, TargetStore } from 'db';
import type { AttackStarter } from './attack-starter.ts';
import type { Enricher } from './enricher.ts';
import type { Planner } from './planner.ts';
import { AgentsServiceError, type TargetChecker } from './target-checker.ts';
import { createTestPlanRouter } from './test-plans.ts';

export function createApp(
  stores: { targetStore: TargetStore; planStore: PlanStore; attackStore: AttackStore },
  enricher: Enricher,
  planner: Planner,
  targetChecker: TargetChecker,
  attackStarter: AttackStarter,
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

  app.post('/attacks/:attackId/stop', (req: Request, res: Response) => {
    const attackId = Number(req.params.attackId);
    const result = Number.isInteger(attackId)
      ? stores.attackStore.requestStop(attackId)
      : 'not_found';
    if (result === 'not_found') {
      return res.status(404).json({ error: 'Match not found' });
    }
    if (result === 'already_ended') {
      return res.status(409).json({
        error: 'This Match has already finished, so there is nothing to stop.',
        code: 'match_finished',
      });
    }
    return res.status(202).json({ stopRequested: true });
  });

  app.post('/targets/:targetId/matches', async (req: Request, res: Response) => {
    const targetId = Number(req.params.targetId);
    const target = store.listTargets().find((entry) => entry.id === targetId);
    if (!target) {
      return res.status(404).json({ error: 'Target not found' });
    }
    const testCaseId = req.body?.testCaseId;
    if (!Number.isInteger(testCaseId) || testCaseId < 1) {
      return res.status(400).json({ error: 'testCaseId must be a positive whole number' });
    }
    const plan = stores.planStore.findCurrentPlan(targetId);
    if (plan?.status !== 'approved') {
      return res.status(409).json({
        error: 'Approve the Test Plan before starting a Match.',
        code: 'plan_not_approved',
      });
    }
    const testCase = plan.testCases.find((entry) => entry.id === testCaseId);
    if (!testCase) {
      return res.status(404).json({
        error: 'That Test Case is not in the current approved Test Plan.',
        code: 'test_case_not_in_plan',
      });
    }
    if (stores.attackStore.hasUnfinishedAttack(testCase.id)) {
      return res.status(409).json({
        error: 'This Test Case already has a Match in progress.',
        code: 'match_in_progress',
      });
    }
    try {
      const { attackId } = await attackStarter.start({ testCase, endpoint: target.endpoint });
      return res.status(201).json({ attackId });
    } catch (error) {
      if (error instanceof AgentsServiceError) {
        return res.status(502).json({
          error: `The Match could not start because the agents service replied with an error (${error.message}).`,
          code: 'agents_service_error',
        });
      }
      return res.status(502).json({
        error:
          'The Match could not start because the agents service is unreachable. Check that it is running, then try again.',
        code: 'agents_service_unreachable',
      });
    }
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
