import { createDatabase } from 'db';
import { createApp } from './app.ts';
import { createHttpEnricher } from './enricher.ts';

const database = createDatabase({ path: process.env.DATABASE_PATH });
const enricher = createHttpEnricher({
  url: process.env.ENRICHMENT_URL ?? 'http://localhost:4111/enrich',
});
const app = createApp(database.targetStore, enricher);

app.listen(3000, () => {
  console.log('API listening on http://localhost:3000');
});
