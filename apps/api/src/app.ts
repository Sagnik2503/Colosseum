import express, { type Express, type Request, type Response } from 'express';

export const app: Express = express();

app.get('/', (req: Request, res: Response) => {
  res.send('hello world');
});

app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok' });
});
