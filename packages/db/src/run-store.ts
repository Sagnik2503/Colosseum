import type { AttackOutcome } from 'contracts';
import { and, asc, desc, eq, isNull, lt } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { fromMicros, toMicros } from './money.ts';
import { attacks, planRuns, testCases } from './schema.ts';

export type PlanRunEnding = NonNullable<(typeof planRuns.$inferSelect)['ending']>;

export interface PlanRun {
  id: number;
  targetId: number;
  testCaseCount: number;
  capUsd: number;
  spentUsd: number;
  ending: PlanRunEnding | null;
  endReason: string | null;
  stopRequested: boolean;
  startedAt: Date;
  endedAt: Date | null;
  matches: { attackId: number; testCaseTitle: string; outcome: AttackOutcome | null }[];
}

export class RunInProgressError extends Error {
  constructor() {
    super('This Target already has a run in progress');
  }
}

export interface RunStore {
  startRun(input: { targetId: number; testCaseIds: number[]; capUsd: number }): number;
  finishRun(runId: number, ending: PlanRunEnding, reason: string): void;
  requestStop(targetId: number, runId: number): number | null;
  findRun(runId: number): PlanRun | null;
  findLatestRun(targetId: number): PlanRun | null;
  interruptUnfinished(startedBefore: Date): number;
}

export function createRunStore(db: BetterSQLite3Database): RunStore {
  const present = (row: typeof planRuns.$inferSelect | undefined): PlanRun | null => {
    if (!row) return null;
    const matches = db
      .select({
        attackId: attacks.id,
        testCaseTitle: testCases.title,
        outcome: attacks.outcome,
        costMicros: attacks.costMicros,
      })
      .from(attacks)
      .innerJoin(testCases, eq(testCases.id, attacks.testCaseId))
      .where(eq(attacks.planRunId, row.id))
      .orderBy(asc(attacks.id))
      .all();
    return {
      id: row.id,
      targetId: row.targetId,
      testCaseCount: row.testCaseIds.length,
      capUsd: fromMicros(row.capMicros),
      spentUsd: fromMicros(matches.reduce((sum, { costMicros }) => sum + (costMicros ?? 0), 0)),
      ending: row.ending,
      endReason: row.endReason,
      stopRequested: row.stopRequestedAt !== null,
      startedAt: row.startedAt,
      endedAt: row.endedAt,
      matches: matches.map(({ attackId, testCaseTitle, outcome }) => ({
        attackId,
        testCaseTitle,
        outcome,
      })),
    };
  };

  return {
    startRun({ targetId, testCaseIds, capUsd }) {
      try {
        return db
          .insert(planRuns)
          .values({ targetId, testCaseIds, capMicros: toMicros(capUsd), startedAt: new Date() })
          .returning()
          .get().id;
      } catch (error) {
        if ((error as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') {
          throw new RunInProgressError();
        }
        throw error;
      }
    },

    finishRun(runId, ending, endReason) {
      db.update(planRuns)
        .set({ ending, endReason, endedAt: new Date() })
        .where(and(eq(planRuns.id, runId), isNull(planRuns.endedAt)))
        .run();
    },

    requestStop(targetId, runId) {
      const stopped = db
        .update(planRuns)
        .set({ stopRequestedAt: new Date() })
        .where(
          and(eq(planRuns.id, runId), eq(planRuns.targetId, targetId), isNull(planRuns.endedAt)),
        )
        .run().changes;
      return stopped > 0 ? runId : null;
    },

    findRun(runId) {
      return present(db.select().from(planRuns).where(eq(planRuns.id, runId)).get());
    },

    findLatestRun(targetId) {
      return present(
        db
          .select()
          .from(planRuns)
          .where(eq(planRuns.targetId, targetId))
          .orderBy(desc(planRuns.id))
          .get(),
      );
    },

    interruptUnfinished(startedBefore) {
      return db
        .update(planRuns)
        .set({
          ending: 'interrupted',
          endReason: 'The agents service restarted before this run finished.',
          endedAt: new Date(),
        })
        .where(and(isNull(planRuns.endedAt), lt(planRuns.startedAt, startedBefore)))
        .run().changes;
    },
  };
}
