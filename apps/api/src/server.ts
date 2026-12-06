import { createDatabase } from 'db';
import { createApp } from './app.ts';
import { createHttpEnricher } from './enricher.ts';
import type { Planner } from './planner.ts';

const database = createDatabase({ path: process.env.DATABASE_PATH });
const enricher = createHttpEnricher({
  url: process.env.ENRICHMENT_URL ?? 'http://localhost:4111/enrich',
});
const planner: Planner = {
  generate: () => Promise.reject(new Error('Test plan generation is not configured')),
  approve: () => Promise.reject(new Error('Test plan approval is not configured')),
};
const app = createApp(database, enricher, planner);

app.listen(3000, () => {
  console.log('API listening on http://localhost:3000');
});
