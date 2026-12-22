import { and, desc, eq, ne } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import type { TestCase, TestCaseDraft, TestCaseProvenance } from 'contracts';
import { testCases, testPlans } from './schema.ts';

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

type PlanRow = typeof testPlans.$inferSelect;
type TestCaseRow = typeof testCases.$inferSelect;

export function toTestCase(row: TestCaseRow): TestCase {
  return {
    id: row.id,
    title: row.title,
    policyIds: row.policyIds,
    checkIds: row.checkIds,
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

export function createPlanStore(db: BetterSQLite3Database): PlanStore {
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

  return {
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
}
