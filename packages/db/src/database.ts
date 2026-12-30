import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { createAttackStore, type AttackStore } from './attack-store.ts';
import { createPlanStore, type PlanStore } from './plan-store.ts';
import { createResultStore, type ResultStore } from './result-store.ts';
import { createRunStore, type RunStore } from './run-store.ts';
import { createTargetStore, type TargetStore } from './target-store.ts';

export interface DatabaseHandle {
  targetStore: TargetStore;
  planStore: PlanStore;
  attackStore: AttackStore;
  resultStore: ResultStore;
  runStore: RunStore;
  migrate(): void;
  close(): void;
}

function isColosseumRoot(folder: string): boolean {
  const manifest = join(folder, 'package.json');
  if (!existsSync(manifest)) return false;
  try {
    return JSON.parse(readFileSync(manifest, 'utf8')).name === 'colosseum';
  } catch {
    return false;
  }
}

export function findRepoRoot(startFolder: string): string {
  let folder = resolve(startFolder);
  while (!isColosseumRoot(folder)) {
    const parent = dirname(folder);
    if (parent === folder) return process.cwd();
    folder = parent;
  }
  return folder;
}

const repoRoot = findRepoRoot(dirname(fileURLToPath(import.meta.url)));
export const defaultDatabasePath = resolve(repoRoot, 'data/colosseum.db');

const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));

export function createDatabase(options: { path?: string } = {}): DatabaseHandle {
  const path = options.path ?? defaultDatabasePath;

  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true });
  }

  const sqlite = new Database(path);
  sqlite.pragma('foreign_keys = ON');

  const db = drizzle(sqlite);
  const targetStore = createTargetStore(db);
  const attackStore = createAttackStore(db, targetStore);

  return {
    targetStore,
    planStore: createPlanStore(db),
    attackStore,
    resultStore: createResultStore(db, attackStore, targetStore),
    runStore: createRunStore(db),
    migrate() {
      migrate(db, { migrationsFolder });
    },
    close() {
      sqlite.close();
    },
  };
}
