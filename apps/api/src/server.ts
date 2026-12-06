import { createDatabase } from 'db';
import { createApp } from './app.ts';
import { createHttpEnricher } from './enricher.ts';
import { createHttpPlanner } from './planner.ts';

const database = createDatabase({ path: process.env.DATABASE_PATH });
const enricher = createHttpEnricher({
  url: process.env.ENRICHMENT_URL ?? 'http://localhost:4111/enrich',
});
const planner = createHttpPlanner({
  baseUrl: process.env.TEST_PLAN_URL ?? 'http://localhost:4111',
});
const app = createApp(database, enricher, planner);

app.listen(3000, () => {
  console.log('API listening on http://localhost:3000');
});
