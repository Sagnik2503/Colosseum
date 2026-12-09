import { createDatabase } from 'db';
import { createApp } from './app.ts';
import { createHttpEnricher } from './enricher.ts';
import { createHttpPlanner } from './planner.ts';
import { createHttpTargetChecker } from './target-checker.ts';

const database = createDatabase({ path: process.env.DATABASE_PATH });
const enricher = createHttpEnricher({
  url: process.env.ENRICHMENT_URL ?? 'http://localhost:4111/enrich',
});
const planner = createHttpPlanner({
  baseUrl: process.env.TEST_PLAN_URL ?? 'http://localhost:4111',
});
const targetChecker = createHttpTargetChecker({
  url: process.env.TARGET_CHECK_URL ?? 'http://localhost:4111/check-target',
});
const app = createApp(database, enricher, planner, targetChecker);

const port = Number(process.env.PORT ?? 3000);

app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
