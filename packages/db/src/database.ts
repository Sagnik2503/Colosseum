import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { asc } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { mkdirSync } from 'node:fs';
import type { Target, TargetContext } from 'contracts';
import { policies, targets } from './schema.ts';

export type SavedTarget = Target & {
  id: number;
  createdAt: Date;
  updatedAt: Date;
};

export interface TargetStore {
  createTarget(target: Target): SavedTarget;
  listTargets(): SavedTarget[];
}

export interface DatabaseHandle {
  targetStore: TargetStore;
  migrate(): void;
  close(): void;
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const defaultDatabasePath = resolve(repoRoot, 'data/colosseum.db');

const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));

type TargetRow = typeof targets.$inferSelect;
type PolicyRow = typeof policies.$inferSelect;

function toContext(row: TargetRow): TargetContext {
  return {
    purpose: row.purpose,
    intendedUsers: row.intendedUsers,
    supportedTasks: row.supportedTasks,
    domainSensitivity: row.domainSensitivity,
    ...(row.anythingElse === null ? {} : { anythingElse: row.anythingElse }),
  };
}

function toSavedTarget(row: TargetRow, policyRows: PolicyRow[]): SavedTarget {
  return {
    id: row.id,
    endpoint: row.endpoint,
    context: toContext(row),
    policies: policyRows.map((policy) => ({
      rule: policy.rule,
      ...(policy.violationNote === null ? {} : { violationNote: policy.violationNote }),
    })),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createDatabase(options: { path?: string } = {}): DatabaseHandle {
  const path = options.path ?? defaultDatabasePath;

  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true });
  }

  const sqlite = new Database(path);
  sqlite.pragma('foreign_keys = ON');

  const db = drizzle(sqlite);

  const targetStore: TargetStore = {
    createTarget(target) {
      return db.transaction((tx) => {
        const now = new Date();
        const row = tx
          .insert(targets)
          .values({
            endpoint: target.endpoint,
            purpose: target.context.purpose,
            intendedUsers: target.context.intendedUsers,
            supportedTasks: target.context.supportedTasks,
            domainSensitivity: target.context.domainSensitivity,
            anythingElse: target.context.anythingElse ?? null,
            createdAt: now,
            updatedAt: now,
          })
          .returning()
          .get();

        const policyRows =
          target.policies.length === 0
            ? []
            : tx
                .insert(policies)
                .values(
                  target.policies.map((policy, position) => ({
                    targetId: row.id,
                    rule: policy.rule,
                    violationNote: policy.violationNote ?? null,
                    position,
                  })),
                )
                .returning()
                .all();

        return toSavedTarget(
          row,
          policyRows.sort((a, b) => a.position - b.position),
        );
      });
    },

    listTargets() {
      const targetRows = db.select().from(targets).orderBy(asc(targets.id)).all();
      const policyRows = db
        .select()
        .from(policies)
        .orderBy(asc(policies.targetId), asc(policies.position))
        .all();

      return targetRows.map((row) =>
        toSavedTarget(
          row,
          policyRows.filter((policy) => policy.targetId === row.id),
        ),
      );
    },
  };

  return {
    targetStore,
    migrate() {
      migrate(db, { migrationsFolder });
    },
    close() {
      sqlite.close();
    },
  };
}
