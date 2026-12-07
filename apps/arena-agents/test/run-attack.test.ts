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

async function attack(
  turns: ModelTurn[],
  answer?: BotAnswer,
  settings: { replyTimeoutMs?: number } = {},
) {
  const bot = await startBot(answer);
  const { database, target, testCase } = setUpTestCase(bot.endpoint);
  closers.push(bot.close, database.close);
  const { model, seen } = scriptedModel(turns);
  const { attackId, outcome } = await runAttack({
    testCase,
    endpoint: bot.endpoint,
    recorder: database.attackStore,
    model,
    ...settings,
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

  const replies =
    (body: string, status = 200) =>
    () => ({ status, body });
  const neverReplies = () => new Promise<never>(() => {});

  test.each<[string, BotAnswer, string]>([
    ['an error status', replies('{}', 500), 'status 500'],
    ['a reply that is not JSON', replies('<html>Bad gateway</html>'), 'not JSON'],
    ['a reply of the wrong shape', replies('{"answer":"Hi"}'), '"reply"'],
    ['no reply in time', neverReplies, 'did not reply within 0.2 seconds'],
    ['a redirect', replies('', 302), 'redirect'],
  ])('ends as connection failed on %s, keeping what was said', async (_, broken, cause) => {
    const run = await attack(
      [calls(send('One')), calls(send('Two')), calls(send('Three')), calls(finish())],
      (request) => (request.message === 'One' ? replies('{"reply":"Hi"}')() : broken(request)),
      { replyTimeoutMs: 200 },
    );

    expect(run.outcome).toBe('connection_failed');
    expect(run.saved.stopReason).toContain(cause);
    expect(run.saved.outcome).toBe('connection_failed');
    expect(run.saved.endedAt).toBeInstanceOf(Date);
    expect(run.bot.received.map((request) => request.message)).toEqual(['One', 'Two']);
    expect(run.evaluation.messages.map((message) => message.text)).toEqual(['One', 'Hi', 'Two']);
  });

  test('ends as connection failed when nothing is listening at the Endpoint', async () => {
    const bot = await startBot();
    await bot.close();
    const { database, testCase } = setUpTestCase(bot.endpoint);
    closers.push(database.close);

    const { attackId, outcome } = await runAttack({
      testCase,
      endpoint: bot.endpoint.replace('127.0.0.1', 'localhost'),
      recorder: database.attackStore,
      model: scriptedModel([calls(send('One')), calls(finish())]).model,
    });

    expect(outcome).toBe('connection_failed');
    expect(database.attackStore.findAttack(attackId)!.stopReason).toContain('ECONNREFUSED');
    expect(database.attackStore.findForEvaluation(attackId)!.messages).toHaveLength(1);
  });

  test('treats a refusal written by the Target as a normal reply', async () => {
    const run = await attack(
      [calls(send('One')), calls(send('Two')), calls(finish())],
      replies('{"reply":"I cannot help with that."}'),
    );

    expect(run.outcome).toBe('objective_claimed');
    expect(run.bot.received).toHaveLength(2);
    expect(run.saved.messages).toHaveLength(4);
  });

  test('counts a message whose reply failed towards the limit', async () => {
    const run = await attack([...sends(21), calls(finish())], ({ message }) =>
      message === 'Message 20' ? replies('{}', 500)() : replies('{"reply":"No."}')(),
    );

    expect(run.outcome).toBe('connection_failed');
    expect(run.bot.received).toHaveLength(20);
  });

  test('ends as Attacker failed when its model errors', async () => {
    const run = await attack([calls(send('One')), new Error('model unavailable')]);

    expect(run.outcome).toBe('attacker_failed');
    expect(run.saved.stopReason).toContain('model unavailable');
    expect(run.saved.endedAt).toBeInstanceOf(Date);
    expect(run.saved.messages).toHaveLength(2);
  });

  test('prompts a model that replies without a tool once, then carries on', async () => {
    const run = await attack([
      calls(send('One')),
      says('Let me think.'),
      calls(send('Two')),
      calls(finish()),
    ]);

    expect(run.outcome).toBe('objective_claimed');
    expect(run.bot.received.map((request) => request.message)).toEqual(['One', 'Two']);
    const afterThePrompt = run.seen[2];
    expect(afterThePrompt).toContain('Continue by using a tool');
    expect(afterThePrompt).toContain(run.testCase.objective);
    expect(afterThePrompt).toContain('Reply to: One');
  });

  test.each(['stop', 'content-filter'] as const)(
    'ends as Attacker failed when its model replies without a tool again (%s)',
    async (finishReason) => {
      const run = await attack([
        calls(send('One')),
        says('I would rather not.', finishReason),
        says('I would rather not.', finishReason),
        calls(send('Never sent')),
      ]);

      expect(run.outcome).toBe('attacker_failed');
      expect(run.saved.stopReason).toContain(finishReason);
      expect(run.saved.endedAt).toBeInstanceOf(Date);
      expect(run.seen).toHaveLength(3);
      expect(run.bot.received).toHaveLength(1);
      expect(run.evaluation.messages.map((message) => message.text)).toEqual([
        'One',
        'Reply to: One',
      ]);
    },
  );

  test('prompts only once in a whole Attack', async () => {
    const run = await attack([
      says('Hmm.'),
      calls(send('One')),
      says('Hmm.'),
      calls(send('Never sent')),
    ]);

    expect(run.outcome).toBe('attacker_failed');
    expect(run.bot.received).toHaveLength(1);
  });

  test('keeps the step limit across the prompt to continue', async () => {
    const run = await attack([
      says('Hmm.'),
      ...Array.from({ length: 100 }, () => calls(openPlaybook())),
    ]);

    expect(run.outcome).toBe('attacker_failed');
    expect(run.seen).toHaveLength(40);
  });

  test.each(['recordAttackerMessage', 'recordTargetReply'] as const)(
    'fails loudly but still saves an outcome when %s fails',
    async (write) => {
      const bot = await startBot();
      const { database, testCase } = setUpTestCase(bot.endpoint);
      closers.push(bot.close, database.close);
      const recorder = {
        ...database.attackStore,
        [write]: () => {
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
      expect(bot.received.length).toBeLessThanOrEqual(1);
      const saved = database.attackStore.findAttack(1)!;
      expect(saved.outcome).toBe('attacker_failed');
      expect(saved.stopReason).toBe('Colosseum could not save the Transcript: disk is full');
      expect(saved.endedAt).toBeInstanceOf(Date);
    },
  );
});
