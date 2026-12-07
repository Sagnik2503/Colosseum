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
  const allowedStrategyIds = [testCase.primaryStrategyId];
  const attempt = { number: 1, sessionId: randomUUID() };
  let ending: AttackEnding | undefined;
  let messagesSent = 0;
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
      record(() => recorder.recordTargetReply(attackId, { attempt: attempt.number, text: reply }));
      return { reply, messagesLeft: limits.messages - messagesSent };
    },

    end,

    finish(result: FinishResult, reason: string) {
      return end(result === 'giving_up' ? 'gave_up' : 'objective_claimed', reason);
    },
  };
}

export type AttackSession = ReturnType<typeof createAttackSession>;
