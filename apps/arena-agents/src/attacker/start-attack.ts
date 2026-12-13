import type { TestCase } from 'contracts';
import type { AttackRecorder } from 'db';
import { describeError } from '../describe-error';
import { runAttack, type AttackerModel } from './run-attack';

export interface AttackStarter {
  (request: { testCase: TestCase; endpoint: string }): Promise<number>;
}

export function createAttackStarter(options: {
  recorder: AttackRecorder;
  model?: AttackerModel;
  replyTimeoutMs?: number;
}): AttackStarter {
  return ({ testCase, endpoint }) =>
    new Promise<number>((resolve, reject) => {
      const recorder: AttackRecorder = {
        ...options.recorder,
        startAttack(input) {
          const attackId = options.recorder.startAttack(input);
          resolve(attackId);
          return attackId;
        },
      };
      runAttack({
        testCase,
        endpoint,
        recorder,
        model: options.model,
        replyTimeoutMs: options.replyTimeoutMs,
      }).catch((error) => {
        reject(error);
        console.error(`Attack failed: ${describeError(error)}`);
      });
    });
}
