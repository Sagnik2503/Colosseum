import express, { type Express, type Request, type Response } from 'express';
import { TargetSchema } from 'contracts';
import type { TargetStore } from 'db';
import type { Enricher } from './enricher.ts';

export function createApp(store: TargetStore, enricher: Enricher): Express {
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

  return app;
}
