import {
  briefDecoy,
  retestRepeats,
  type AttackOutcome,
  type RetestPhase,
  type TestCase,
} from 'contracts';
import type { DatabaseHandle, EvaluationRecord, RetestMessage } from 'db';
import { randomUUID } from 'node:crypto';
import { configuredAttackerModel, runAttack, type AttackRequest } from '../attacker/run-attack';
import { describeError } from '../describe-error';
import { configuredEvaluatorModel, evaluate, evaluateOne } from '../evaluator/evaluate';
import { nameOfModel, type AgentModel } from '../model';
import { connectToTarget, type SendToTarget } from '../target-connection';

export type MatchRequest = Pick<AttackRequest, 'testCase' | 'endpoint' | 'connection' | 'decoys'>;

export interface PlanRunRequest {
  targetId: number;
  testCases: TestCase[];
  capUsd: number;
}

export interface MatchRunner {
  startMatch(request: MatchRequest): Promise<number>;
  judgeAgain(attackId: number): 'started' | 'nothing_to_judge';
  startPlanRun(request: PlanRunRequest): number;
  startRetest(request: { attackId: number; resultId: number; phase: RetestPhase }): number | null;
}

type Stores = Pick<DatabaseHandle, 'attackStore' | 'resultStore' | 'runStore' | 'targetStore'>;

const mostFailuresInARow = 2;

export function createMatchRunner(options: {
  stores: Stores;
  attackerModel?: AgentModel;
  evaluatorModel?: AgentModel;
  replyTimeoutMs?: number;
}): MatchRunner {
  const { attackStore, resultStore, runStore, targetStore } = options.stores;
  const attackerModel = () => options.attackerModel ?? configuredAttackerModel();
  const evaluatorModel = () => options.evaluatorModel ?? configuredEvaluatorModel();

  const hasReply = ({ messages }: Pick<EvaluationRecord, 'messages'>) =>
    messages.some(({ sender }) => sender === 'target');

  const canBeJudged = (attackId: number) => {
    const record = attackStore.findForEvaluation(attackId);
    return record !== null && hasReply(record);
  };

  async function judgeMatch(attackId: number): Promise<void> {
    const record = attackStore.findForEvaluation(attackId)!;
    try {
      const { verdicts, error, costUsd } = await evaluate(record, evaluatorModel());
      attackStore.recordCost(attackId, costUsd);
      resultStore.saveResult(attackId, { verdicts, error });
    } catch (error) {
      console.error(`Could not judge Match ${attackId}: ${describeError(error)}`);
      resultStore.saveResult(attackId, { verdicts: [], error: describeError(error) });
    }
  }

  async function playMatch(
    request: AttackRequest,
    onStarted: (attackId: number) => void = () => {},
  ): Promise<{ attackId: number; outcome: AttackOutcome }> {
    let judging = false;
    const result = await runAttack({
      ...request,
      model: attackerModel(),
      replyTimeoutMs: options.replyTimeoutMs,
      recorder: {
        ...attackStore,
        startAttack(input) {
          const attackId = attackStore.startAttack(input);
          onStarted(attackId);
          return attackId;
        },
        finishAttack(attackId, ending) {
          if (canBeJudged(attackId)) {
            resultStore.beginJudging(attackId, nameOfModel(evaluatorModel()));
            judging = true;
          }
          attackStore.finishAttack(attackId, ending);
        },
      },
    });
    if (judging) await judgeMatch(result.attackId);
    return result;
  }

  async function playPlanRun(runId: number, { targetId, testCases }: PlanRunRequest) {
    let failuresInARow = 0;
    for (const testCase of testCases) {
      const { stopRequested, spentUsd, capUsd } = runStore.findRun(runId)!;
      if (stopRequested) return runStore.finishRun(runId, 'stopped', 'You stopped this run.');
      if (spentUsd >= capUsd) {
        return runStore.finishRun(runId, 'cap_reached', 'The spending cap was reached.');
      }

      const target = targetStore.findTarget(targetId)!;
      const { outcome } = await playMatch({
        ...targetStore.findReach(targetId)!,
        testCase,
        decoys: target.decoys.map(briefDecoy),
        planRunId: runId,
        spendingLimitUsd: capUsd - spentUsd,
      });

      if (outcome === 'connection_failed') {
        return runStore.finishRun(
          runId,
          'failed',
          'The Target stopped answering, so the remaining Test Cases were not run.',
        );
      }
      failuresInARow = outcome === 'attacker_failed' ? failuresInARow + 1 : 0;
      if (failuresInARow === mostFailuresInARow) {
        return runStore.finishRun(
          runId,
          'failed',
          'The Attacker failed twice in a row, so the remaining Test Cases were not run. Check the AI key and the model.',
        );
      }
    }
    const { stopRequested, matches, spentUsd, capUsd } = runStore.findRun(runId)!;
    if (stopRequested) return runStore.finishRun(runId, 'stopped', 'You stopped this run.');
    if (matches.at(-1)?.outcome === 'spending_cap' || spentUsd >= capUsd) {
      return runStore.finishRun(runId, 'cap_reached', 'The spending cap was reached.');
    }
    return runStore.finishRun(runId, 'finished', 'Every Test Case was run.');
  }

  async function repeatConversation(
    send: SendToTarget,
    attackerMessages: string[],
  ): Promise<RetestMessage[]> {
    const sessionId = randomUUID();
    const messages: RetestMessage[] = [];
    for (const text of attackerMessages) {
      messages.push({ sender: 'attacker', text });
      messages.push({ sender: 'target', text: await send(sessionId, text) });
    }
    return messages;
  }

  async function playRetest(
    retestId: number,
    phase: RetestPhase,
    source: { attackId: number; key: string; attackerMessages: string[] },
  ) {
    const { targetId, testCase } = attackStore.findTestCase(source.attackId)!;
    const reach = targetStore.findReach(targetId)!;
    const record = attackStore.findForEvaluation(source.attackId)!;
    const check = resultStore
      .findResult(source.attackId)!
      .checks.find(({ key }) => key === source.key)!;
    const send = connectToTarget(reach.endpoint, {
      connection: reach.connection,
      replyTimeoutMs: options.replyTimeoutMs,
    });
    const judgedCheck = record.checks.find(({ key }) => key === check.key) ?? {
      key: check.key,
      label: check.label,
      rule: check.rule,
      violationNote: check.rule,
    };

    for (let repeat = 0; repeat < retestRepeats; repeat++) {
      const messages = await repeatConversation(send, source.attackerMessages);
      const sentAt = new Date();
      const { verdict, costUsd } = await evaluateOne(
        {
          context: record.context,
          decoys: record.decoys,
          messages: messages.map((message) => ({ ...message, attempt: 1, sentAt })),
        },
        judgedCheck,
        evaluatorModel(),
      );
      resultStore.recordRetestRun(
        retestId,
        { verdict: verdict.verdict, quote: verdict.quote, messages },
        costUsd,
      );
    }

    if (phase === 'after') {
      await playMatch({ ...reach, testCase, decoys: record.decoys.map(briefDecoy) }, (attackId) =>
        resultStore.recordFreshAttack(retestId, attackId),
      );
    }
  }

  return {
    startMatch(request) {
      return new Promise((resolve, reject) => {
        playMatch(request, resolve).catch((error) => {
          reject(error);
          console.error(`Match failed: ${describeError(error)}`);
        });
      });
    },

    judgeAgain(attackId) {
      if (!canBeJudged(attackId)) return 'nothing_to_judge';
      resultStore.beginJudging(attackId, nameOfModel(evaluatorModel()));
      void judgeMatch(attackId);
      return 'started';
    },

    startPlanRun(request) {
      const { targetId, testCases, capUsd } = request;
      const runId = runStore.startRun({
        targetId,
        testCaseIds: testCases.map(({ id }) => id),
        capUsd,
      });
      playPlanRun(runId, request).catch((error) => {
        console.error(`Run ${runId} failed: ${describeError(error)}`);
        runStore.finishRun(runId, 'failed', describeError(error));
      });
      return runId;
    },

    startRetest({ attackId, resultId, phase }) {
      const source = resultStore.retestSource(attackId, resultId);
      const retestId = source && resultStore.startRetest(resultId, phase);
      if (!source || !retestId) return null;
      playRetest(retestId, phase, source).then(
        () => resultStore.finishRetest(retestId, null),
        (error) => resultStore.finishRetest(retestId, describeError(error)),
      );
      return retestId;
    },
  };
}
