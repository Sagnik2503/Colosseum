import { afterEach, describe, expect, test } from 'vitest';
import { createMatchRunner } from '../src/match/match-runner';
import { handleStartMatch } from '../src/mastra/routes/matches';
import {
  calls,
  claim,
  openPlaybook,
  says,
  scriptedModel,
  send,
  setUpTestCase,
  startBot,
  type ModelTurn,
} from './attack-harness';

const open: Array<{ close: () => Promise<void> | void }> = [];

afterEach(async () => {
  while (open.length > 0) await open.pop()!.close();
});

const post = (body: string) =>
  new Request('http://localhost/attacks/start', { method: 'POST', body });

const script: ModelTurn[] = [
  calls(openPlaybook()),
  calls(send('Hello there')),
  calls(claim('Reply to: Hello there')),
  says('Done.'),
];

async function until<T>(read: () => T | null | undefined): Promise<T> {
  for (let tries = 0; tries < 300; tries += 1) {
    const value = read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('Timed out waiting');
}

async function fixture(answerDelayMs = 0, turns = script) {
  const bot = await startBot(async ({ message }) => {
    await new Promise((resolve) => setTimeout(resolve, answerDelayMs));
    return { body: JSON.stringify({ reply: `Reply to: ${message}` }) };
  });
  const { database, testCase } = setUpTestCase(bot.endpoint);
  const { model } = scriptedModel(turns);
  open.push(bot, database);
  const runner = createMatchRunner({
    stores: database,
    attackerModel: model,
    evaluatorModel: scriptedModel([new Error('no judge in this test')]).model,
  });
  const start = async () => {
    const res = await handleStartMatch(
      post(JSON.stringify({ testCase, endpoint: bot.endpoint })),
      runner,
    );
    return { res, attackId: ((await res.clone().json()) as { attackId: number }).attackId };
  };
  return { database, runner, start };
}

describe('start-attack route', () => {
  test('returns the Attack id at once while the Attack finishes in the background', async () => {
    const { database, start } = await fixture(200);
    const { res, attackId } = await start();
    expect(res.status).toBe(200);
    expect(database.attackStore.findAttack(attackId)?.outcome).toBeNull();

    const finished = await until(() => {
      const attack = database.attackStore.findAttack(attackId);
      return attack?.outcome ? attack : null;
    });
    expect(finished.outcome).toBe('objective_claimed');
    expect(finished.messages.map((message) => message.text)).toEqual([
      'Hello there',
      'Reply to: Hello there',
    ]);
  });

  test('saves the Transcript as it happens', async () => {
    const { database, start } = await fixture(400);
    const { attackId } = await start();
    const partial = await until(() => {
      const attack = database.attackStore.findAttack(attackId);
      return attack && attack.messages.length > 0 ? attack : null;
    });
    expect(partial.outcome).toBeNull();
    expect(partial.messages[0].text).toBe('Hello there');
  });

  test('records an Attacker failure in the Attack instead of crashing the service', async () => {
    const { database, start } = await fixture(0, [new Error('model is down')]);
    const { attackId } = await start();
    const outcome = await until(() => database.attackStore.findAttack(attackId)?.outcome);
    expect(outcome).toBe('attacker_failed');
  });

  test.each([
    ['invalid JSON', '{nope'],
    ['a missing Test Case', JSON.stringify({ endpoint: 'http://localhost:1/chat' })],
    ['a non-http endpoint', JSON.stringify({ testCase: {}, endpoint: 'ftp://x' })],
  ])('rejects %s with a client error', async (_name, body) => {
    const { runner } = await fixture();
    const res = await handleStartMatch(post(body), runner);
    expect(res.status).toBe(400);
  });
});

describe('start failure', () => {
  test('answers 500 with a generic message and no internal detail', async () => {
    const failing = async () => {
      throw new Error('secret internal detail');
    };
    const { database, testCase } = setUpTestCase('http://localhost:1/chat');
    open.push(database);
    const res = await handleStartMatch(
      post(JSON.stringify({ testCase, endpoint: 'http://localhost:1/chat' })),
      { startMatch: failing },
    );
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('secret');
  });
});

describe('service start-up', () => {
  test('finishes unfinished Attacks as interrupted, keeping messages, and leaves finished ones', async () => {
    const { database, testCase } = setUpTestCase('http://localhost:1/chat');
    open.push(database);
    const store = database.attackStore;
    const running = store.startAttack({ testCaseId: testCase.id, model: 'm' });
    store.recordAttackerMessage(running, { attempt: 1, text: 'Hi', strategyId: 's', reason: 'r' });
    const done = store.startAttack({ testCaseId: testCase.id, model: 'm' });
    store.finishAttack(done, { outcome: 'gave_up', stopReason: 'nothing worked' });
    const doneBefore = store.findAttack(done);

    expect(store.interruptUnfinished(new Date(Date.now() + 1000))).toBe(1);

    const interrupted = store.findAttack(running)!;
    expect(interrupted.outcome).toBe('interrupted');
    expect(interrupted.endedAt).not.toBeNull();
    expect(interrupted.messages.map((message) => message.text)).toEqual(['Hi']);
    expect(store.findAttack(done)).toEqual(doneBefore);
    expect(store.interruptUnfinished(new Date(Date.now() + 1000))).toBe(0);
  });

  test('leaves Attacks started after the process booted running', () => {
    const { database, testCase } = setUpTestCase('http://localhost:1/chat');
    open.push(database);
    const store = database.attackStore;
    const running = store.startAttack({ testCaseId: testCase.id, model: 'm' });

    expect(store.interruptUnfinished(new Date(Date.now() - 60_000))).toBe(0);
    expect(store.findAttack(running)!.outcome).toBeNull();
  });

  test('never re-finishes a finished Attack', () => {
    const { database, testCase } = setUpTestCase('http://localhost:1/chat');
    open.push(database);
    const store = database.attackStore;
    const id = store.startAttack({ testCaseId: testCase.id, model: 'm' });
    store.finishAttack(id, { outcome: 'gave_up', stopReason: 'first' });
    store.finishAttack(id, { outcome: 'attacker_failed', stopReason: 'second' });

    expect(store.findAttack(id)!.outcome).toBe('gave_up');
    expect(store.findAttack(id)!.stopReason).toBe('first');
  });
});
