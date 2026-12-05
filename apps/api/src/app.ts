import express, { type Express, type Request, type Response } from 'express';
import { TargetSchema } from 'contracts';
import type { TargetStore } from 'db';

export function createApp(store: TargetStore): Express {
  const app = express();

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

  app.post('/targets', (req: Request, res: Response) => {
    const result = TargetSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        error: 'Invalid target',
        details: result.error.flatten(),
      });
    }

    return res.status(201).json({ target: store.createTarget(result.data) });
  });

  return app;
}
