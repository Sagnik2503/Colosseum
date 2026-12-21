import { createDatabase, type DatabaseHandle } from 'db';

let liveDatabase: DatabaseHandle | null = null;

export function sharedDatabase(): DatabaseHandle {
  liveDatabase ??= createDatabase({ path: process.env.DATABASE_PATH });
  return liveDatabase;
}
