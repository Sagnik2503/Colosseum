import type { AttackOutcome, MessageSender } from 'contracts';
import { asc, eq } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { attackMessages, attacks, policies, testCases, testPlans } from './schema.ts';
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

export interface SavedAttack {
  id: number;
  testCaseId: number;
  model: string;
  outcome: AttackOutcome | null;
  stopReason: string | null;
  startedAt: Date;
  endedAt: Date | null;
  messages: SavedAttackMessage[];
}

export interface EvaluationRecord {
  messages: AttackMessage[];
  policies: SavedPolicy[];
}

export interface AttackRecorder {
  startAttack(input: { testCaseId: number; model: string }): number;
  recordAttackerMessage(
    attackId: number,
    message: { attempt: number; text: string; strategyId: string; reason: string },
  ): void;
  recordTargetReply(attackId: number, message: { attempt: number; text: string }): void;
  finishAttack(attackId: number, ending: { outcome: AttackOutcome; stopReason: string }): void;
}

export interface AttackStore extends AttackRecorder {
  findAttack(attackId: number): SavedAttack | null;
  findForEvaluation(attackId: number): EvaluationRecord | null;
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

    finishAttack(attackId, ending) {
      db.update(attacks)
        .set({ ...ending, endedAt: new Date() })
        .where(eq(attacks.id, attackId))
        .run();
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
  };
}
