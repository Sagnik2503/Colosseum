import { createDatabase, defaultDatabasePath } from './index.ts';

const path = process.env.DATABASE_PATH ?? defaultDatabasePath;
const database = createDatabase({ path });

database.migrate();
database.close();

console.log(`Migrations applied to ${path}`);
