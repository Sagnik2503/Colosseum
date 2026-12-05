import { createDatabase } from 'db';
import { createApp } from './app.ts';

const database = createDatabase({ path: process.env.DATABASE_PATH });
const app = createApp(database.targetStore);

app.listen(3000, () => {
  console.log('API listening on http://localhost:3000');
});
