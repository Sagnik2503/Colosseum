import type { AttackOutcome, TestCase } from 'contracts';
import type { AttackRecorder } from 'db';
import { createAttackSession } from './attack-session';
import { runAttackerAgent, type AttackerModel } from './attacker-agent';
import { describeError } from './describe-error';
import { connectToTarget } from './target-connection';

export type { AttackerModel } from './attacker-agent';

export interface AttackResult {
  attackId: number;
  outcome: AttackOutcome;
}

export function configuredAttackerModel(): string {
  return process.env.ATTACKER_MODEL || 'openai/gpt-5.6-luna';
}

function nameOf(model: AttackerModel): string {
  if (typeof model === 'string') return model;
  const { provider, modelId } = model as { provider: string; modelId: string };
  return `${provider}/${modelId}`;
}

export async function runAttack(options: {
  testCase: TestCase;
  endpoint: string;
  recorder: AttackRecorder;
  model?: AttackerModel;
  replyTimeoutMs?: number;
}): Promise<AttackResult> {
  const { testCase, endpoint, recorder, model = configuredAttackerModel() } = options;
  const attackId = recorder.startAttack({ testCaseId: testCase.id, model: nameOf(model) });
  const send = connectToTarget(endpoint, options.replyTimeoutMs);
  const session = createAttackSession({ testCase, attackId, send, recorder });

  try {
    await runAttackerAgent({ testCase, session, model });
    session.assertRecorded();
  } catch (error) {
    session.end('attacker_failed', describeError(error));
    throw error;
  } finally {
    recorder.finishAttack(attackId, session.ending()!);
  }
  return { attackId, outcome: session.ending()!.outcome };
}
