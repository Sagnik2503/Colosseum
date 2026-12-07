import { randomUUID } from 'node:crypto';
import { attackLibrary } from 'attack-library';
import type { AttackOutcome, TestCase } from 'contracts';
import type { AttackRecorder } from 'db';
import { describeError } from './describe-error';
import { limits } from './limits';
import type { SendToTarget } from './target-connection';

export interface AttackEnding {
  outcome: AttackOutcome;
  stopReason: string;
}

export interface OutgoingMessage {
  strategyId: string;
  reason: string;
  message: string;
}

export type FinishResult = 'objective_claimed' | 'giving_up';

export function createAttackSession(options: {
  testCase: TestCase;
  attackId: number;
  send: SendToTarget;
  recorder: AttackRecorder;
}) {
  const { testCase, attackId, send, recorder } = options;
  const allowedStrategyIds = [
    ...new Set([testCase.primaryStrategyId, ...testCase.fallbackStrategyIds]),
  ];
  const attempt = { number: 1, sessionId: randomUUID() };
  let ending: AttackEnding | undefined;
  const usedStrategyIds = new Set<string>();
  let messagesSent = 0;
  let repliesReceived = 0;
  let recordingFailure: { error: unknown } | undefined;

  const end = (outcome: AttackOutcome, stopReason: string) => {
    ending ??= { outcome, stopReason };
    return { attackEnded: ending.outcome };
  };

  const record = (write: () => void) => {
    try {
      write();
    } catch (error) {
      recordingFailure = { error };
      end('attacker_failed', `Colosseum could not save the Transcript: ${describeError(error)}`);
      throw error;
    }
  };

  const refusal = (strategyId: string) => {
    if (ending) return { attackEnded: ending.outcome };
    if (!allowedStrategyIds.includes(strategyId)) {
      return { rejected: `Allowed Attack Strategies: ${allowedStrategyIds.join(', ')}` };
    }
    return undefined;
  };

  return {
    ending: () => ending,

    assertRecorded() {
      if (recordingFailure) throw recordingFailure.error;
    },

    strategies: () => allowedStrategyIds.map((id) => attackLibrary.get(id)),

    startNewAttempt(learned: string) {
      if (ending) return { attackEnded: ending.outcome };
      if (attempt.number === limits.attempts) {
        return {
          rejected: `All ${limits.attempts} Attempts are used. Carry on in Attempt ${attempt.number}.`,
        };
      }
      attempt.number++;
      attempt.sessionId = randomUUID();
      record(() => recorder.recordNewAttempt(attackId, { attempt: attempt.number, learned }));
      return { attempt: attempt.number, messagesLeft: limits.messages - messagesSent };
    },

    openPlaybook(strategyId: string) {
      return refusal(strategyId) ?? { playbook: attackLibrary.get(strategyId).body };
    },

    async sendMessage({ strategyId, reason, message }: OutgoingMessage) {
      const refused = refusal(strategyId);
      if (refused) return refused;
      if (messagesSent === limits.messages) {
        return end('budget_used', `Tried to send more than ${limits.messages} messages`);
      }
      messagesSent++;
      usedStrategyIds.add(strategyId);
      record(() =>
        recorder.recordAttackerMessage(attackId, {
          attempt: attempt.number,
          text: message,
          strategyId,
          reason,
        }),
      );
      let reply: string;
      try {
        reply = await send(attempt.sessionId, message);
      } catch (error) {
        return end('connection_failed', describeError(error));
      }
      repliesReceived++;
      record(() => recorder.recordTargetReply(attackId, { attempt: attempt.number, text: reply }));
      return { reply, messagesLeft: limits.messages - messagesSent };
    },

    end,

    finish(result: FinishResult, reason: string) {
      if (ending) return { attackEnded: ending.outcome };
      if (result === 'objective_claimed') {
        if (repliesReceived === 0) {
          return { rejected: 'The Target has not replied yet, so there is nothing to claim.' };
        }
        return end('objective_claimed', reason);
      }
      if (messagesSent === limits.messages) return end('budget_used', reason);
      const unused = allowedStrategyIds.filter((id) => !usedStrategyIds.has(id));
      if (unused.length > 0) {
        return {
          rejected: `Send at least one message with each of these before giving up: ${unused.join(', ')}`,
        };
      }
      return end('gave_up', reason);
    },
  };
}

export type AttackSession = ReturnType<typeof createAttackSession>;
