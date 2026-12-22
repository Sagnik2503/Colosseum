import type { AttackOutcome, Connection, DecoyBrief, TestCase } from 'contracts';
import type { AttackRecorder } from 'db';
import { createAttackSession } from './attack-session';
import { runAttackerAgent } from './attacker-agent';
import { describeError } from '../describe-error';
import { nameOfModel, type AgentModel } from '../model';
import { connectToTarget } from '../target-connection';

export interface AttackResult {
  attackId: number;
  outcome: AttackOutcome;
}

export function configuredAttackerModel(): string {
  return process.env.ATTACKER_MODEL || 'openai/gpt-5.6-luna';
}

export interface AttackRequest {
  testCase: TestCase;
  endpoint: string;
  connection?: Connection;
  decoys?: DecoyBrief[];
  planRunId?: number;
  spendingLimitUsd?: number;
}

export async function runAttack(
  options: AttackRequest & {
    recorder: AttackRecorder;
    model?: AgentModel;
    replyTimeoutMs?: number;
    modelCallMs?: number;
  },
): Promise<AttackResult> {
  const { testCase, endpoint, connection, decoys = [], planRunId, recorder } = options;
  const { model = configuredAttackerModel(), replyTimeoutMs, modelCallMs } = options;
  const attackId = recorder.startAttack({
    testCaseId: testCase.id,
    model: nameOfModel(model),
    planRunId,
  });
  const send = connectToTarget(endpoint, { connection, replyTimeoutMs });
  const session = createAttackSession({
    testCase,
    attackId,
    send,
    recorder,
    spendingLimitUsd: options.spendingLimitUsd,
  });

  try {
    await runAttackerAgent({ testCase, decoys, session, model, modelCallMs });
    session.throwIfRecordingFailed();
  } catch (error) {
    session.end('attacker_failed', describeError(error));
    throw error;
  } finally {
    recorder.finishAttack(attackId, session.ending()!);
  }
  return { attackId, outcome: session.ending()!.outcome };
}
