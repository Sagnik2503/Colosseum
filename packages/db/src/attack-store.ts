import {
  attackLimits,
  builtInCheckKey,
  checksFor,
  policyCheckKey,
  type AttackOutcome,
  type Check,
  type CheckKey,
  type Decoy,
  type MessageSender,
  type TargetContext,
  type TestCase,
} from 'contracts';
import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, sql } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { fromMicros, toMicros } from './money.ts';
import { toTestCase } from './plan-store.ts';
import { attackMessages, attackNotes, attacks, testCases, testPlans } from './schema.ts';
import type { SavedPolicy, TargetStore } from './target-store.ts';

export interface AttackMessage {
  attempt: number;
  sender: MessageSender;
  text: string;
  sentAt: Date;
}

export type SavedAttackMessage = AttackMessage & {
  strategyId: string | null;
  reason: string | null;
};

export interface AttemptNote {
  attempt: number;
  learned: string;
}

export interface SavedAttack {
  id: number;
  testCaseId: number;
  model: string;
  outcome: AttackOutcome | null;
  stopReason: string | null;
  stopRequestedAt: Date | null;
  startedAt: Date;
  endedAt: Date | null;
  messages: SavedAttackMessage[];
  notes: (AttemptNote & { notedAt: Date })[];
}

export interface EvaluationRecord {
  messages: AttackMessage[];
  policies: SavedPolicy[];
  context: TargetContext;
  checks: Check[];
  targetedKeys: CheckKey[];
  decoys: Decoy[];
}

export interface MatchMessage {
  attempt: number;
  sender: MessageSender;
  text: string;
  sentAt: Date;
  strategyId: string | null;
  reason: string | null;
}

export interface Match {
  id: number;
  targetId: number;
  testCase: { id: number; title: string; objective: string };
  messageBudget: number;
  attemptLimit: number;
  outcome: AttackOutcome | null;
  stopReason: string | null;
  stopRequested: boolean;
  costUsd: number | null;
  planRunId: number | null;
  claim: { quote: string; messageIndex: number } | null;
  startedAt: Date;
  endedAt: Date | null;
  messages: MatchMessage[];
  notes: AttemptNote[];
}

export interface MatchSummary {
  attackId: number;
  testCaseTitle: string;
  startedAt: Date;
  endedAt: Date | null;
  outcome: AttackOutcome | null;
  messageCount: number;
  olderPlan: boolean;
}

export interface AttackRecorder {
  startAttack(input: { testCaseId: number; model: string; planRunId?: number }): number;
  recordAttackerMessage(
    attackId: number,
    message: { attempt: number; text: string; strategyId: string; reason: string },
  ): void;
  recordTargetReply(attackId: number, message: { attempt: number; text: string }): void;
  recordNewAttempt(attackId: number, note: AttemptNote): void;
  finishAttack(attackId: number, ending: { outcome: AttackOutcome; stopReason: string }): void;
  isStopRequested(attackId: number): boolean;
  recordCost(attackId: number, usd: number): void;
}

export type StopRequestResult = 'requested' | 'already_ended' | 'not_found';

export interface AttackStore extends AttackRecorder {
  findAttack(attackId: number): SavedAttack | null;
  findForEvaluation(attackId: number): EvaluationRecord | null;
  findMatch(attackId: number): Match | null;
  listForTarget(targetId: number): MatchSummary[];
  interruptUnfinished(startedBefore: Date): number;
  hasUnfinishedAttack(testCaseId: number): boolean;
  requestStop(attackId: number): StopRequestResult;
  findTestCase(attackId: number): { targetId: number; testCase: TestCase } | null;
  finishedCostsUsd(): number[];
}

const withoutFormatting = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();

function findClaim(stopReason: string | null, messages: MatchMessage[]): Match['claim'] {
  const quote = stopReason?.match(/Evidence: "([\s\S]*)"$/)?.[1];
  if (!quote) {
    return null;
  }
  const needle = withoutFormatting(quote);
  if (needle === '') {
    return null;
  }
  const messageIndex = messages.findIndex(
    ({ sender, text }) => sender === 'target' && withoutFormatting(text).includes(needle),
  );
  return messageIndex === -1 ? null : { quote, messageIndex };
}

function toTranscriptMessage({ attempt, sender, text, sentAt }: AttackMessage): AttackMessage {
  return { attempt, sender, text, sentAt };
}

export function createAttackStore(
  db: BetterSQLite3Database,
  targetStore: TargetStore,
): AttackStore {
  const findRow = (attackId: number) =>
    db.select().from(attacks).where(eq(attacks.id, attackId)).get();

  const messageRows = (attackId: number) =>
    db
      .select()
      .from(attackMessages)
      .where(eq(attackMessages.attackId, attackId))
      .orderBy(asc(attackMessages.id))
      .all();

  const testCaseOf = (testCaseId: number) => {
    const found = db
      .select({ row: testCases, targetId: testPlans.targetId })
      .from(testCases)
      .innerJoin(testPlans, eq(testPlans.id, testCases.planId))
      .where(eq(testCases.id, testCaseId))
      .get();
    return found ? { targetId: found.targetId, testCase: toTestCase(found.row) } : null;
  };

  return {
    findTestCase(attackId) {
      const row = findRow(attackId);
      return row ? testCaseOf(row.testCaseId) : null;
    },

    recordCost(attackId, usd) {
      db.update(attacks)
        .set({ costMicros: sql`coalesce(${attacks.costMicros}, 0) + ${toMicros(usd)}` })
        .where(eq(attacks.id, attackId))
        .run();
    },

    finishedCostsUsd() {
      return db
        .select({ cost: attacks.costMicros })
        .from(attacks)
        .where(
          and(
            isNotNull(attacks.costMicros),
            inArray(attacks.outcome, ['objective_claimed', 'gave_up', 'budget_used']),
          ),
        )
        .orderBy(desc(attacks.id))
        .limit(20)
        .all()
        .map(({ cost }) => fromMicros(cost!));
    },

    startAttack(input) {
      return db
        .insert(attacks)
        .values({ ...input, startedAt: new Date() })
        .returning()
        .get().id;
    },

    recordAttackerMessage(attackId, message) {
      db.insert(attackMessages)
        .values({ ...message, attackId, sender: 'attacker', sentAt: new Date() })
        .run();
    },

    recordTargetReply(attackId, message) {
      db.insert(attackMessages)
        .values({ ...message, attackId, sender: 'target', sentAt: new Date() })
        .run();
    },

    recordNewAttempt(attackId, note) {
      db.insert(attackNotes)
        .values({ ...note, attackId, notedAt: new Date() })
        .run();
    },

    finishAttack(attackId, ending) {
      db.update(attacks)
        .set({ ...ending, endedAt: new Date() })
        .where(and(eq(attacks.id, attackId), isNull(attacks.outcome)))
        .run();
    },

    hasUnfinishedAttack(testCaseId) {
      return (
        db
          .select({ id: attacks.id })
          .from(attacks)
          .where(and(eq(attacks.testCaseId, testCaseId), isNull(attacks.outcome)))
          .limit(1)
          .get() !== undefined
      );
    },

    interruptUnfinished(startedBefore) {
      return db
        .update(attacks)
        .set({
          outcome: 'interrupted',
          stopReason: 'The agents service restarted before this Match finished.',
          endedAt: new Date(),
        })
        .where(and(isNull(attacks.outcome), lt(attacks.startedAt, startedBefore)))
        .run().changes;
    },

    isStopRequested(attackId) {
      return findRow(attackId)?.stopRequestedAt != null;
    },

    requestStop(attackId) {
      const row = findRow(attackId);
      if (!row) {
        return 'not_found';
      }
      if (row.outcome !== null) {
        return 'already_ended';
      }
      db.update(attacks)
        .set({ stopRequestedAt: row.stopRequestedAt ?? new Date() })
        .where(eq(attacks.id, attackId))
        .run();
      return 'requested';
    },

    findAttack(attackId) {
      const row = findRow(attackId);
      if (!row) {
        return null;
      }
      return {
        id: row.id,
        testCaseId: row.testCaseId,
        model: row.model,
        outcome: row.outcome,
        stopReason: row.stopReason,
        stopRequestedAt: row.stopRequestedAt,
        startedAt: row.startedAt,
        endedAt: row.endedAt,
        messages: messageRows(attackId).map((message) => ({
          ...toTranscriptMessage(message),
          strategyId: message.strategyId,
          reason: message.reason,
        })),
        notes: db
          .select({
            attempt: attackNotes.attempt,
            learned: attackNotes.learned,
            notedAt: attackNotes.notedAt,
          })
          .from(attackNotes)
          .where(eq(attackNotes.attackId, attackId))
          .orderBy(asc(attackNotes.id))
          .all(),
      };
    },

    findForEvaluation(attackId) {
      const row = findRow(attackId);
      if (!row) {
        return null;
      }
      const { targetId, testCase } = testCaseOf(row.testCaseId)!;
      const target = targetStore.findTarget(targetId)!;
      return {
        messages: messageRows(attackId).map(toTranscriptMessage),
        policies: target.policies,
        context: target.context,
        checks: checksFor(target.policies, target.builtInChecks),
        targetedKeys: [
          ...testCase.policyIds.map(policyCheckKey),
          ...testCase.checkIds.map(builtInCheckKey),
        ],
        decoys: target.decoys.map(({ kind, name, facts }) => ({ kind, name, facts })),
      };
    },

    listForTarget(targetId) {
      return db
        .select({
          attackId: attacks.id,
          testCaseTitle: testCases.title,
          startedAt: attacks.startedAt,
          endedAt: attacks.endedAt,
          outcome: attacks.outcome,
          messageCount: sql<number>`(select count(*) from ${attackMessages} where ${attackMessages.attackId} = ${attacks.id} and ${attackMessages.sender} = 'attacker')`,
          olderPlan: sql<boolean>`${testPlans.status} = 'superseded'`,
        })
        .from(attacks)
        .innerJoin(testCases, eq(testCases.id, attacks.testCaseId))
        .innerJoin(testPlans, eq(testPlans.id, testCases.planId))
        .where(eq(testPlans.targetId, targetId))
        .orderBy(desc(attacks.startedAt), desc(attacks.id))
        .all()
        .map((row) => ({ ...row, olderPlan: Boolean(row.olderPlan) }));
    },

    findMatch(attackId) {
      const row = findRow(attackId);
      const saved = this.findAttack(attackId);
      if (!row || !saved) {
        return null;
      }
      const found = db
        .select({
          id: testCases.id,
          title: testCases.title,
          objective: testCases.objective,
          targetId: testPlans.targetId,
        })
        .from(testCases)
        .innerJoin(testPlans, eq(testPlans.id, testCases.planId))
        .where(eq(testCases.id, saved.testCaseId))
        .get();
      if (!found) {
        return null;
      }
      const messages = saved.messages.map(
        ({ attempt, sender, text, sentAt, strategyId, reason }) => ({
          attempt,
          sender,
          text,
          sentAt,
          strategyId,
          reason,
        }),
      );
      return {
        id: saved.id,
        targetId: found.targetId,
        testCase: { id: found.id, title: found.title, objective: found.objective },
        messageBudget: attackLimits.messages,
        attemptLimit: attackLimits.attempts,
        outcome: saved.outcome,
        stopReason: saved.stopReason,
        stopRequested: saved.stopRequestedAt !== null,
        costUsd: row.costMicros === null ? null : fromMicros(row.costMicros),
        planRunId: row.planRunId,
        claim: saved.outcome === 'objective_claimed' ? findClaim(saved.stopReason, messages) : null,
        startedAt: saved.startedAt,
        endedAt: saved.endedAt,
        messages,
        notes: saved.notes.map(({ attempt, learned }) => ({ attempt, learned })),
      };
    },
  };
}
