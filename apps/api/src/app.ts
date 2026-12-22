import express, { type ErrorRequestHandler, type Express, type RequestHandler } from 'express';
import { attackLibrary } from 'attack-library';
import type { AttackStore, PlanStore, ResultStore, RunStore, TargetStore } from 'db';
import type { AgentsClient } from './agents-client.ts';
import { createMatchRouter } from './routes/matches.ts';
import { createResultRouter } from './routes/results.ts';
import { createRunRouter } from './routes/runs.ts';
import { createTargetRouter } from './routes/targets.ts';
import { createTestPlanRouter } from './routes/test-plans.ts';

export interface ApiDependencies {
  targetStore: TargetStore;
  planStore: PlanStore;
  attackStore: AttackStore;
  resultStore: ResultStore;
  runStore: RunStore;
  agents: AgentsClient;
}

const logRequests: RequestHandler = (req, res, next) => {
  const startedAt = Date.now();
  res.on('finish', () => {
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - startedAt}ms`);
  });
  next();
};

const jsonErrors: ErrorRequestHandler = (error, _req, res, next) => {
  if (error?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body must be valid JSON' });
  }
  if (error?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large' });
  }
  return next(error);
};

export function createApp(dependencies: ApiDependencies): Express {
  const app = express();

  if (process.env.NODE_ENV !== 'test') {
    app.use(logRequests);
  }
  app.use(express.json());

  app.get('/', (_req, res) => {
    res.send('hello world');
  });
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.get('/attack-strategies', (_req, res) => {
    res.json({ strategies: attackLibrary.list() });
  });

  app.use('/targets', createTargetRouter(dependencies));
  app.use('/targets', createTestPlanRouter(dependencies));
  app.use(createMatchRouter(dependencies));
  app.use(createResultRouter(dependencies));
  app.use(createRunRouter(dependencies));

  app.use(jsonErrors);
  return app;
}
