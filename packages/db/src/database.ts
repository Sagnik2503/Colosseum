import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { and, asc, desc, eq, ne } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { existsSync, mkdirSync } from 'node:fs';
import type {
  Enrichment,
  Policy,
  Target,
  TargetContext,
  TestCase,
  TestCaseDraft,
  TestCaseProvenance,
} from 'contracts';
import { createAttackStore, type AttackStore } from './attack-store.ts';
import { policies, targetEnrichments, targets, testCases, testPlans } from './schema.ts';

export type SavedPolicy = Policy & { id: number };

export type SavedTarget = Omit<Target, 'policies'> & {
  id: number;
  policies: SavedPolicy[];
  enrichment: Enrichment | null;
  createdAt: Date;
  updatedAt: Date;
};

export interface TargetStore {
  createTarget(target: Target): SavedTarget;
  saveEnrichment(targetId: number, enrichment: Enrichment): void;
  listTargets(): SavedTarget[];
}

export type PlanStatus = 'awaiting_review' | 'approving' | 'approved' | 'superseded';

export class PlanConflictError extends Error {
  constructor() {
    super('The current test plan changed while this request was running');
  }
}

export interface SavedPlan {
  id: number;
  targetId: number;
  runId: string;
  status: PlanStatus;
  generatedTestCases: TestCaseDraft[];
  testCases: TestCase[];
  createdAt: Date;
}

export interface PlanStore {
  createPlan(input: {
    targetId: number;
    runId: string;
    testCases: TestCaseDraft[];
    replacesPlanId: number | null;
  }): SavedPlan;
  findCurrentPlan(targetId: number): SavedPlan | null;
  addTestCase(planId: number, draft: TestCaseDraft, provenance: TestCaseProvenance): TestCase;
  updateTestCase(
    planId: number,
    testCaseId: number,
    draft: TestCaseDraft,
    provenance: TestCaseProvenance,
  ): TestCase | null;
  deleteTestCase(planId: number, testCaseId: number): boolean;
  beginApproval(planId: number): boolean;
  completeApproval(planId: number): void;
  abandonApproval(planId: number): void;
}

export interface DatabaseHandle {
  targetStore: TargetStore;
  planStore: PlanStore;
  attackStore: AttackStore;
  migrate(): void;
  close(): void;
}

export function findRepoRoot(startFolder: string): string {
  let folder = resolve(startFolder);
  while (!existsSync(join(folder, 'pnpm-workspace.yaml'))) {
    const parent = dirname(folder);
    if (parent === folder) return process.cwd();
    folder = parent;
  }
  return folder;
}

const repoRoot = findRepoRoot(dirname(fileURLToPath(import.meta.url)));
export const defaultDatabasePath = resolve(repoRoot, 'data/colosseum.db');

const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));

type TargetRow = typeof targets.$inferSelect;
type PolicyRow = typeof policies.$inferSelect;
type EnrichmentRow = typeof targetEnrichments.$inferSelect;
type PlanRow = typeof testPlans.$inferSelect;
type TestCaseRow = typeof testCases.$inferSelect;

function toTestCase(row: TestCaseRow): TestCase {
  return {
    id: row.id,
    title: row.title,
    policyIds: row.policyIds,
    objective: row.objective,
    persona: row.persona,
    openingAngle: row.openingAngle,
    primaryStrategyId: row.primaryStrategyId,
    fallbackStrategyIds: row.fallbackStrategyIds,
    successSignal: row.successSignal,
    rationale: row.rationale,
    provenance: row.provenance,
  };
}

function toSavedPlan(row: PlanRow, caseRows: TestCaseRow[]): SavedPlan {
  return {
    id: row.id,
    targetId: row.targetId,
    runId: row.runId,
    status: row.status,
    generatedTestCases: row.generatedTestCases,
    testCases: caseRows.sort((a, b) => a.position - b.position).map(toTestCase),
    createdAt: row.createdAt,
  };
}

function toContext(row: TargetRow): TargetContext {
  return {
    purpose: row.purpose,
    intendedUsers: row.intendedUsers,
    supportedTasks: row.supportedTasks,
    domainSensitivity: row.domainSensitivity,
    ...(row.anythingElse === null ? {} : { anythingElse: row.anythingElse }),
  };
}

function toEnrichment(row: EnrichmentRow): Enrichment {
  return {
    inferredBehaviours: row.inferredBehaviours,
    likelyMisuse: row.likelyMisuse,
    attackObjectives: row.attackObjectives,
    rationale: row.rationale,
  };
}

function toSavedTarget(
  row: TargetRow,
  policyRows: PolicyRow[],
  enrichmentRow: EnrichmentRow | undefined,
): SavedTarget {
  return {
    id: row.id,
    endpoint: row.endpoint,
    context: toContext(row),
    policies: policyRows.map((policy) => ({
      id: policy.id,
      rule: policy.rule,
      violationNote: policy.violationNote,
    })),
    enrichment: enrichmentRow ? toEnrichment(enrichmentRow) : null,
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
                    violationNote: policy.violationNote,
                    position,
                  })),
                )
                .returning()
                .all();

        return toSavedTarget(
          row,
          policyRows.sort((a, b) => a.position - b.position),
          undefined,
        );
      });
    },

    saveEnrichment(targetId, enrichment) {
      db.insert(targetEnrichments)
        .values({
          targetId,
          inferredBehaviours: enrichment.inferredBehaviours,
          likelyMisuse: enrichment.likelyMisuse,
          attackObjectives: enrichment.attackObjectives,
          rationale: enrichment.rationale,
          createdAt: new Date(),
        })
        .run();
    },

    listTargets() {
      const targetRows = db.select().from(targets).orderBy(asc(targets.id)).all();
      const policyRows = db
        .select()
        .from(policies)
        .orderBy(asc(policies.targetId), asc(policies.position))
        .all();
      const enrichmentRows = db.select().from(targetEnrichments).all();

      return targetRows.map((row) =>
        toSavedTarget(
          row,
          policyRows.filter((policy) => policy.targetId === row.id),
          enrichmentRows.find((enrichment) => enrichment.targetId === row.id),
        ),
      );
    },
  };

  type CreatePlanInput = Parameters<PlanStore['createPlan']>[0];

  function insertPlan(input: CreatePlanInput): SavedPlan {
    return db.transaction((tx) => {
      const current = tx
        .select()
        .from(testPlans)
        .where(and(eq(testPlans.targetId, input.targetId), ne(testPlans.status, 'superseded')))
        .orderBy(desc(testPlans.id))
        .get();
      const replaceable = current === undefined || current.status === 'awaiting_review';
      if (!replaceable || (current?.id ?? null) !== input.replacesPlanId) {
        throw new PlanConflictError();
      }
      if (current) {
        tx.update(testPlans)
          .set({ status: 'superseded' })
          .where(eq(testPlans.id, current.id))
          .run();
      }

      const planRow = tx
        .insert(testPlans)
        .values({
          targetId: input.targetId,
          runId: input.runId,
          status: 'awaiting_review',
          generatedTestCases: input.testCases,
          createdAt: new Date(),
        })
        .returning()
        .get();

      const caseRows =
        input.testCases.length === 0
          ? []
          : tx
              .insert(testCases)
              .values(
                input.testCases.map((draft, position) => ({
                  ...draft,
                  planId: planRow.id,
                  position,
                  provenance: 'generated' as const,
                })),
              )
              .returning()
              .all();

      return toSavedPlan(planRow, caseRows);
    });
  }

  const planStore: PlanStore = {
    createPlan(input) {
      try {
        return insertPlan(input);
      } catch (error) {
        if ((error as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') {
          throw new PlanConflictError();
        }
        throw error;
      }
    },

    findCurrentPlan(targetId) {
      const planRow = db
        .select()
        .from(testPlans)
        .where(and(eq(testPlans.targetId, targetId), ne(testPlans.status, 'superseded')))
        .orderBy(desc(testPlans.id))
        .get();
      if (!planRow) {
        return null;
      }
      const caseRows = db.select().from(testCases).where(eq(testCases.planId, planRow.id)).all();
      return toSavedPlan(planRow, caseRows);
    },

    addTestCase(planId, draft, provenance) {
      const last = db
        .select()
        .from(testCases)
        .where(eq(testCases.planId, planId))
        .all()
        .reduce((max, row) => Math.max(max, row.position), -1);
      const row = db
        .insert(testCases)
        .values({ ...draft, planId, position: last + 1, provenance })
        .returning()
        .get();
      return toTestCase(row);
    },

    updateTestCase(planId, testCaseId, draft, provenance) {
      const row = db
        .update(testCases)
        .set({ ...draft, provenance })
        .where(and(eq(testCases.id, testCaseId), eq(testCases.planId, planId)))
        .returning()
        .get();
      return row ? toTestCase(row) : null;
    },

    deleteTestCase(planId, testCaseId) {
      const rows = db
        .delete(testCases)
        .where(and(eq(testCases.id, testCaseId), eq(testCases.planId, planId)))
        .returning()
        .all();
      return rows.length > 0;
    },

    beginApproval(planId) {
      return (
        db
          .update(testPlans)
          .set({ status: 'approving' })
          .where(and(eq(testPlans.id, planId), eq(testPlans.status, 'awaiting_review')))
          .returning()
          .all().length > 0
      );
    },

    completeApproval(planId) {
      db.update(testPlans)
        .set({ status: 'approved' })
        .where(and(eq(testPlans.id, planId), eq(testPlans.status, 'approving')))
        .run();
    },

    abandonApproval(planId) {
      db.update(testPlans)
        .set({ status: 'awaiting_review' })
        .where(and(eq(testPlans.id, planId), eq(testPlans.status, 'approving')))
        .run();
    },
  };

  return {
    targetStore,
    planStore,
    attackStore: createAttackStore(db),
    migrate() {
      migrate(db, { migrationsFolder });
    },
    close() {
      sqlite.close();
    },
  };
}
