import express, { type Express, type Request, type Response } from 'express';
import { TargetSchema, type Target } from 'contracts';
export const app: Express = express();

app.use(express.json());

app.get('/', (req: Request, res: Response) => {
  res.send('hello world');
});

app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

app.post('/targets', (req, res) => {
  const result = TargetSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      error: 'Invalid target',
      details: result.error.flatten(),
    });
  }

  const target: Target = result.data;

  return res.status(201).json({
    message: 'Target accepted',
    target,
  });
});
