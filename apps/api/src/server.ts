import { createDatabase } from 'db';
import { createHttpAgentsClient } from './agents-client.ts';
import { createApp } from './app.ts';

const database = createDatabase({ path: process.env.DATABASE_PATH });
const agents = createHttpAgentsClient({
  baseUrl: process.env.AGENTS_URL ?? 'http://localhost:4111',
});
const app = createApp({ ...database, agents });

const port = Number(process.env.PORT ?? 3000);

app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
