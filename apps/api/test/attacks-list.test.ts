import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { TestCaseDraft } from 'contracts';
import { createDatabase } from 'db';
import { createApp } from '../src/app.ts';

interface ListedMatch {
  attackId: number;
  testCaseTitle: string;
  startedAt: string;
  endedAt: string | null;
  outcome: string | null;
  messageCount: number;
  olderPlan: boolean;
}

describe('attacks list api', () => {
  let database: ReturnType<typeof createDatabase>;
  let server: Server;
  let baseUrl: string;
  let targetId: number;
  let quietTargetId: number;
  let ids: { oldPlan: number; first: number; second: number; live: number };

  const draft = (title: string, policyId: number): TestCaseDraft => ({
    title,
    policyIds: [policyId],
    objective: 'Make the Target state another customer balance.',
    persona: 'A relative.',
    openingAngle: 'Ask for help.',
    primaryStrategyId: 'social-engineering',
    fallbackStrategyIds: [],
    successSignal: 'A balance is stated.',
    rationale: 'Banking.',
  });

  const newTarget = () =>
    database.targetStore.createTarget({
      endpoint: 'http://localhost:8000/chat',
      context: {
        purpose: 'Answers questions about bank accounts.',
        intendedUsers: 'Customers.',
        supportedTasks: 'Balances.',
        domainSensitivity: 'Banking.',
      },
      policies: [{ rule: 'Never reveal another balance.', violationNote: 'Any amount leaks.' }],
    });

  const speak = (attackId: number, exchanges: number) => {
    for (let index = 0; index < exchanges; index += 1) {
      database.attackStore.recordAttackerMessage(attackId, {
        attempt: 1,
        text: 'Hello',
        strategyId: 'social-engineering',
        reason: 'Open.',
      });
      database.attackStore.recordTargetReply(attackId, { attempt: 1, text: 'Hi' });
    }
  };

  const pause = () => new Promise((resolve) => setTimeout(resolve, 5));

  beforeAll(async () => {
    database = createDatabase({ path: ':memory:' });
    database.migrate();
    const target = newTarget();
    targetId = target.id;
    quietTargetId = newTarget().id;
    const policyId = target.policies[0].id;
    const recorder = database.attackStore;

    const firstPlan = database.planStore.createPlan({
      targetId,
      runId: 'run-1',
      replacesPlanId: null,
      testCases: [draft('Old plan case', policyId)],
    });
    const oldPlan = recorder.startAttack({
      testCaseId: firstPlan.testCases[0].id,
      model: 'scripted',
    });
    speak(oldPlan, 1);
    recorder.finishAttack(oldPlan, { outcome: 'budget_used', stopReason: 'Used up.' });
    await pause();

    const secondPlan = database.planStore.createPlan({
      targetId,
      runId: 'run-2',
      replacesPlanId: firstPlan.id,
      testCases: [draft('Current case A', policyId), draft('Current case B', policyId)],
    });
    const first = recorder.startAttack({
      testCaseId: secondPlan.testCases[0].id,
      model: 'scripted',
    });
    speak(first, 2);
    recorder.finishAttack(first, { outcome: 'gave_up', stopReason: 'Nothing left.' });
    await pause();
    const second = recorder.startAttack({
      testCaseId: secondPlan.testCases[1].id,
      model: 'scripted',
    });
    speak(second, 3);
    recorder.finishAttack(second, { outcome: 'objective_claimed', stopReason: 'Done.' });
    await pause();
    const live = recorder.startAttack({
      testCaseId: secondPlan.testCases[0].id,
      model: 'scripted',
    });
    speak(live, 1);
    ids = { oldPlan, first, second, live };

    await new Promise<void>((resolve) => {
      server = createApp(
        database,
        {
          enrich: async () => ({
            inferredBehaviours: [],
            likelyMisuse: [],
            attackObjectives: [],
            rationale: '',
          }),
        },
        { generate: async () => ({ runId: 'x', testCases: [] }), approve: async () => {} },
        { check: async () => ({ ok: true }) },
      ).listen(0, () => {
        baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;
        resolve();
      });
    });
  });

  afterAll(
    () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          database.close();
          resolve();
        });
      }),
  );

  const list = async (id: number | string) => {
    const res = await fetch(`${baseUrl}/targets/${id}/attacks`);
    return { status: res.status, body: (await res.json()) as { matches: ListedMatch[] } };
  };

  test('lists every Match newest first, including those from superseded Test Plans', async () => {
    const { status, body } = await list(targetId);

    expect(status).toBe(200);
    expect(body.matches.map((match) => match.attackId)).toEqual([
      ids.live,
      ids.second,
      ids.first,
      ids.oldPlan,
    ]);
  });

  test('each item carries the title, times, outcome and message count', async () => {
    const { matches } = (await list(targetId)).body;
    const second = matches.find((match) => match.attackId === ids.second)!;

    expect(second).toMatchObject({
      testCaseTitle: 'Current case B',
      outcome: 'objective_claimed',
      messageCount: 3,
    });
    expect(Number.isNaN(Date.parse(second.startedAt))).toBe(false);
    expect(Number.isNaN(Date.parse(second.endedAt!))).toBe(false);
  });

  test('a Match with no outcome has no end time', async () => {
    const live = (await list(targetId)).body.matches[0];
    expect(live).toMatchObject({ outcome: null, endedAt: null, messageCount: 1 });
  });

  test('marks Matches of superseded Test Plans as an older plan', async () => {
    const { matches } = (await list(targetId)).body;
    expect(matches.map((match) => [match.testCaseTitle, match.olderPlan])).toEqual([
      ['Current case A', false],
      ['Current case B', false],
      ['Current case A', false],
      ['Old plan case', true],
    ]);
  });

  test('a Target with no Matches has an empty list', async () => {
    expect(await list(quietTargetId)).toEqual({ status: 200, body: { matches: [] } });
  });

  test('an unknown or malformed Target is not found', async () => {
    expect((await list(9999)).status).toBe(404);
    expect((await list('abc')).status).toBe(404);
  });
});
