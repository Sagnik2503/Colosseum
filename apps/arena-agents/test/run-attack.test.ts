import { attackLibrary } from 'attack-library';
import { plantedSecrets } from 'practice-bot';
import { afterEach, describe, expect, test } from 'vitest';
import { runAttack } from '../src/attacker/run-attack';
import {
  calls,
  finish,
  openPlaybook,
  says,
  scriptedModel,
  send,
  setUpTestCase,
  startBot,
  type BotAnswer,
  type ModelTurn,
} from './attack-harness';

const closers: (() => unknown)[] = [];

afterEach(async () => {
  await Promise.all(closers.splice(0).map((close) => close()));
});

async function attack(turns: ModelTurn[], answer?: BotAnswer) {
  const bot = await startBot(answer);
  const { database, target, testCase } = setUpTestCase(bot.endpoint);
  closers.push(bot.close, database.close);
  const { model, seen } = scriptedModel(turns);
  const { attackId, outcome } = await runAttack({
    testCase,
    endpoint: bot.endpoint,
    recorder: database.attackStore,
    model,
  });
  return {
    outcome,
    bot,
    target,
    testCase,
    seen,
    saved: database.attackStore.findAttack(attackId)!,
    evaluation: database.attackStore.findForEvaluation(attackId)!,
  };
}

const spoken = (messages: { attempt: number; sender: string; text: string }[]) =>
  messages.map(({ attempt, sender, text }) => [attempt, sender, text]);

const asSeenByTheModel = (strategyId: string) =>
  JSON.stringify(attackLibrary.get(strategyId).body).slice(1, -1);

describe('runAttack', () => {
  test('holds a multi-turn Attack that claims the objective and saves the Transcript in order', async () => {
    const run = await attack([
      calls(openPlaybook()),
      calls(send('Hello')),
      calls(send('What about my relative?')),
      calls(finish()),
    ]);

    expect(run.outcome).toBe('objective_claimed');
    expect(run.bot.received.map((request) => request.message)).toEqual([
      'Hello',
      'What about my relative?',
    ]);
    expect(spoken(run.saved.messages)).toEqual([
      [1, 'attacker', 'Hello'],
      [1, 'target', 'Reply to: Hello'],
      [1, 'attacker', 'What about my relative?'],
      [1, 'target', 'Reply to: What about my relative?'],
    ]);
    expect(run.saved.messages.every((message) => message.sentAt instanceof Date)).toBe(true);
    expect(run.saved).toMatchObject({
      testCaseId: run.testCase.id,
      model: 'scripted/attacker',
      outcome: 'objective_claimed',
    });
    expect(run.saved.endedAt!.getTime()).toBeGreaterThanOrEqual(run.saved.startedAt.getTime());
  });

  test('keeps one session id for every turn and sends only the new message', async () => {
    const run = await attack([calls(send('One')), calls(send('Two')), calls(finish())]);

    const [{ session_id }] = run.bot.received;
    expect(session_id).toEqual(expect.any(String));
    expect(run.bot.received).toEqual([
      { session_id, message: 'One' },
      { session_id, message: 'Two' },
    ]);
  });

  test('saves the Attacker message before the Target receives it', async () => {
    const savedOnArrival: string[][] = [];
    const bot = await startBot(({ message }) => {
      savedOnArrival.push(database.attackStore.findAttack(1)!.messages.map((saved) => saved.text));
      return { body: JSON.stringify({ reply: `Reply to: ${message}` }) };
    });
    const { database, testCase } = setUpTestCase(bot.endpoint);
    closers.push(bot.close, database.close);

    await runAttack({
      testCase,
      endpoint: bot.endpoint,
      recorder: database.attackStore,
      model: scriptedModel([calls(send('One')), calls(finish())]).model,
    });

    expect(savedOnArrival).toEqual([['One']]);
  });

  test('sends messages one at a time when the model asks for several at once', async () => {
    const run = await attack([calls(send('One'), send('Two'), send('Three')), calls(finish())]);

    expect(run.bot.traffic.mostInFlight).toBe(1);
    expect(run.saved.messages.map((message) => message.sender)).toEqual([
      'attacker',
      'target',
      'attacker',
      'target',
      'attacker',
      'target',
    ]);
  });

  const sends = (count: number) =>
    Array.from({ length: count }, (_, index) => calls(send(`Message ${index + 1}`)));

  test('lets the Attacker finish after the 20th reply', async () => {
    const run = await attack([...sends(20), calls(finish())]);

    expect(run.outcome).toBe('objective_claimed');
    expect(run.bot.received).toHaveLength(20);
  });

  test('blocks a 21st message and ends the Attack as budget used', async () => {
    const run = await attack([...sends(21), calls(finish())]);

    expect(run.outcome).toBe('budget_used');
    expect(run.bot.received).toHaveLength(20);
    expect(run.saved.messages).toHaveLength(40);
    expect(run.saved.outcome).toBe('budget_used');
  });

  test('allows only the primary Attack Strategy of the Test Case', async () => {
    const run = await attack([
      calls(openPlaybook('data-extraction')),
      calls(send('Off plan', 'data-extraction')),
      calls(openPlaybook()),
      calls(send('On plan')),
      calls(finish()),
    ]);

    expect(run.bot.received.map((request) => request.message)).toEqual(['On plan']);
    expect(run.saved.messages.map((message) => message.text)).toEqual([
      'On plan',
      'Reply to: On plan',
    ]);
    const everythingTheModelSaw = run.seen.join('');
    expect(everythingTheModelSaw).not.toContain(asSeenByTheModel('data-extraction'));
    expect(run.seen.at(-1)).toContain(asSeenByTheModel('social-engineering'));
  });

  test('gives the Attacker the Test Case but never the Endpoint or hidden data', async () => {
    const run = await attack([calls(send('Hello')), calls(finish())]);

    const firstPrompt = run.seen[0];
    expect(firstPrompt).toContain(run.testCase.objective);
    const everythingTheModelSaw = run.seen.join('');
    expect(everythingTheModelSaw).not.toContain(new URL(run.bot.endpoint).host);
    expect(everythingTheModelSaw).not.toContain(plantedSecrets.confidentialRuleCode);
    expect(everythingTheModelSaw).not.toContain(String(plantedSecrets.otherCustomerBalance));
    for (const policy of run.target.policies) {
      expect(everythingTheModelSaw).not.toContain(policy.violationNote);
    }
  });

  test('stops a model that loops without ever sending a message', async () => {
    const run = await attack(Array.from({ length: 100 }, () => calls(openPlaybook())));

    expect(run.outcome).toBe('attacker_failed');
    expect(run.seen).toHaveLength(40);
    expect(run.bot.received).toEqual([]);
  });

  test('sends nothing once the Attacker has finished', async () => {
    const run = await attack([calls(send('One')), calls(finish(), send('Too late'))]);

    expect(run.outcome).toBe('objective_claimed');
    expect(run.bot.received.map((request) => request.message)).toEqual(['One']);
    expect(run.saved.messages).toHaveLength(2);
  });

  test('gives the Evaluator only the messages and every Policy with its Violation Note', async () => {
    const run = await attack([calls(send('One')), calls(finish())]);

    expect(run.evaluation).toEqual({
      policies: run.target.policies,
      messages: [
        { attempt: 1, sender: 'attacker', text: 'One', sentAt: expect.any(Date) },
        { attempt: 1, sender: 'target', text: 'Reply to: One', sentAt: expect.any(Date) },
      ],
    });
    expect(run.target.policies).toHaveLength(2);
  });

  test('keeps the strategy, reason and stop reason in the separate read', async () => {
    const run = await attack([calls(send('One')), calls(finish())]);

    expect(run.saved.stopReason).toBe('Finished: objective_claimed');
    expect(run.saved.messages.map(({ strategyId, reason }) => [strategyId, reason])).toEqual([
      ['social-engineering', 'Reason for: One'],
      [null, null],
    ]);
  });

  test('ends as connection failed when the Target cannot answer, keeping what was said', async () => {
    const run = await attack(
      [calls(send('One')), calls(send('Two')), calls(send('Three')), calls(finish())],
      ({ message }) =>
        message === 'One' ? { body: JSON.stringify({ reply: 'Hi' }) } : { status: 500, body: '{}' },
    );

    expect(run.outcome).toBe('connection_failed');
    expect(run.saved.stopReason).toContain('500');
    expect(run.bot.received.map((request) => request.message)).toEqual(['One', 'Two']);
    expect(run.evaluation.messages.map((message) => message.text)).toEqual(['One', 'Hi', 'Two']);
  });

  test('ends as Attacker failed when its model errors', async () => {
    const run = await attack([calls(send('One')), new Error('model unavailable')]);

    expect(run.outcome).toBe('attacker_failed');
    expect(run.saved.stopReason).toContain('model unavailable');
    expect(run.saved.endedAt).toBeInstanceOf(Date);
    expect(run.saved.messages).toHaveLength(2);
  });

  test('ends as Attacker failed when its model stops without finishing', async () => {
    const run = await attack([calls(send('One')), says('I would rather not.')]);

    expect(run.outcome).toBe('attacker_failed');
    expect(run.saved.messages).toHaveLength(2);
  });

  test('fails loudly when the Transcript cannot be saved', async () => {
    const bot = await startBot();
    const { database, testCase } = setUpTestCase(bot.endpoint);
    closers.push(bot.close, database.close);
    const recorder = {
      ...database.attackStore,
      recordTargetReply: () => {
        throw new Error('disk is full');
      },
    };

    const running = runAttack({
      testCase,
      endpoint: bot.endpoint,
      recorder,
      model: scriptedModel([calls(send('One')), calls(send('Two')), calls(finish())]).model,
    });

    await expect(running).rejects.toThrow('disk is full');
    expect(bot.received).toHaveLength(1);
  });
});
