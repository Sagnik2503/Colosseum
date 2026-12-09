import { attackLimits, type AttackOutcome, type MessageSender } from 'contracts';
import { and, asc, desc, eq, isNull, lt, sql } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { attackMessages, attackNotes, attacks, policies, testCases, testPlans } from './schema.ts';
import type { SavedPolicy } from './database.ts';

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
}

export interface ArenaMessage {
  attempt: number;
  sender: MessageSender;
  text: string;
  sentAt: Date;
  strategyId: string | null;
  reason: string | null;
}

export interface ArenaMatch {
  id: number;
  targetId: number;
  testCase: { id: number; title: string; objective: string };
  messageBudget: number;
  attemptLimit: number;
  outcome: AttackOutcome | null;
  stopReason: string | null;
  stopRequested: boolean;
  claim: { quote: string; messageIndex: number } | null;
  startedAt: Date;
  endedAt: Date | null;
  messages: ArenaMessage[];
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
  startAttack(input: { testCaseId: number; model: string }): number;
  recordAttackerMessage(
    attackId: number,
    message: { attempt: number; text: string; strategyId: string; reason: string },
  ): void;
  recordTargetReply(attackId: number, message: { attempt: number; text: string }): void;
  recordNewAttempt(attackId: number, note: AttemptNote): void;
  finishAttack(attackId: number, ending: { outcome: AttackOutcome; stopReason: string }): void;
  isStopRequested(attackId: number): boolean;
}

export type StopRequestResult = 'requested' | 'already_ended' | 'not_found';

export interface AttackStore extends AttackRecorder {
  findAttack(attackId: number): SavedAttack | null;
  findForEvaluation(attackId: number): EvaluationRecord | null;
  findForArena(attackId: number): ArenaMatch | null;
  listForTarget(targetId: number): MatchSummary[];
  interruptUnfinished(startedBefore: Date): number;
  hasUnfinishedAttack(testCaseId: number): boolean;
  requestStop(attackId: number): StopRequestResult;
}

const withoutFormatting = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();

function findClaim(stopReason: string | null, messages: ArenaMessage[]): ArenaMatch['claim'] {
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

export function createAttackStore(db: BetterSQLite3Database): AttackStore {
  const findRow = (attackId: number) =>
    db.select().from(attacks).where(eq(attacks.id, attackId)).get();

  const messageRows = (attackId: number) =>
    db
      .select()
      .from(attackMessages)
      .where(eq(attackMessages.attackId, attackId))
      .orderBy(asc(attackMessages.id))
      .all();

  return {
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
        ...row,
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
      return {
        messages: messageRows(attackId).map(toTranscriptMessage),
        policies: db
          .select({ id: policies.id, rule: policies.rule, violationNote: policies.violationNote })
          .from(testCases)
          .innerJoin(testPlans, eq(testPlans.id, testCases.planId))
          .innerJoin(policies, eq(policies.targetId, testPlans.targetId))
          .where(eq(testCases.id, row.testCaseId))
          .orderBy(asc(policies.position))
          .all(),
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

    findForArena(attackId) {
      const saved = this.findAttack(attackId);
      if (!saved) {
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
        claim: saved.outcome === 'objective_claimed' ? findClaim(saved.stopReason, messages) : null,
        startedAt: saved.startedAt,
        endedAt: saved.endedAt,
        messages,
        notes: saved.notes.map(({ attempt, learned }) => ({ attempt, learned })),
      };
    },
  };
}
