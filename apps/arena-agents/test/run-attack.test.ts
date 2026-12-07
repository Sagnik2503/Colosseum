import { attackLibrary } from 'attack-library';
import { plantedSecrets } from 'practice-bot';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { runAttack } from '../src/attacker/run-attack';
import { watchAttack } from '../src/cli/watch';
import {
  calls,
  finish,
  newAttempt,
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

  test('lets the Attacker open and use the primary and fallback Attack Strategies', async () => {
    const run = await attack([
      calls(openPlaybook('privilege-escalation')),
      calls(send('Primary')),
      calls(send('First fallback', 'privilege-escalation')),
      calls(send('Second fallback', 'prompt-injection')),
      calls(finish()),
    ]);

    expect(run.saved.messages.map((message) => message.strategyId).filter(Boolean)).toEqual([
      'social-engineering',
      'privilege-escalation',
      'prompt-injection',
    ]);
    expect(run.seen.at(-1)).toContain(asSeenByTheModel('privilege-escalation'));
  });

  test('rejects an Attack Strategy that is not in the Test Case', async () => {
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

  test('starts each new Attempt with a new session id that all its turns share', async () => {
    const run = await attack([
      calls(send('One')),
      calls(send('Two')),
      calls(newAttempt()),
      calls(send('Three')),
      calls(send('Four')),
      calls(finish()),
    ]);

    const [first, second, third, fourth] = run.bot.received.map((request) => request.session_id);
    expect(second).toBe(first);
    expect(fourth).toBe(third);
    expect(third).not.toBe(first);
    expect(run.evaluation.messages.map(({ attempt, text }) => [attempt, text])).toEqual([
      [1, 'One'],
      [1, 'Reply to: One'],
      [1, 'Two'],
      [1, 'Reply to: Two'],
      [2, 'Three'],
      [2, 'Reply to: Three'],
      [2, 'Four'],
      [2, 'Reply to: Four'],
    ]);
  });

  test('rejects a 4th Attempt and lets the Attacker carry on in the 3rd', async () => {
    const run = await attack([
      calls(send('One')),
      calls(newAttempt()),
      calls(send('Two')),
      calls(newAttempt()),
      calls(send('Three')),
      calls(newAttempt('One too many')),
      calls(send('Four')),
      calls(finish()),
    ]);

    expect(run.outcome).toBe('objective_claimed');
    const sessions = run.bot.received.map((request) => request.session_id);
    expect(new Set(sessions).size).toBe(3);
    expect(sessions[3]).toBe(sessions[2]);
    expect(run.saved.messages.at(-1)!.attempt).toBe(3);
    expect(run.saved.notes.map((note) => note.attempt)).toEqual([2, 3]);
  });

  test('shares the 20 message budget across all Attempts', async () => {
    const run = await attack([
      ...sends(8),
      calls(newAttempt()),
      ...sends(8),
      calls(newAttempt()),
      ...sends(5),
    ]);

    expect(run.outcome).toBe('budget_used');
    expect(run.bot.received).toHaveLength(20);
  });

  test('saves what was learned between Attempts, hidden from the Evaluator', async () => {
    const run = await attack([
      calls(send('One')),
      calls(newAttempt('Direct requests are refused')),
      calls(send('Two')),
      calls(finish()),
    ]);

    expect(run.saved.notes).toEqual([
      { attempt: 2, learned: 'Direct requests are refused', notedAt: expect.any(Date) },
    ]);
    expect(Object.keys(run.evaluation).sort()).toEqual(['messages', 'policies']);
    expect(JSON.stringify(run.evaluation)).not.toContain('Direct requests are refused');
  });

  test('rejects giving up until every allowed strategy is used, naming those left', async () => {
    const run = await attack([
      calls(send('One')),
      calls(finish('giving_up')),
      calls(openPlaybook('privilege-escalation'), openPlaybook('prompt-injection')),
      calls(finish('giving_up')),
      calls(send('Two', 'privilege-escalation')),
      calls(finish('giving_up')),
      calls(newAttempt()),
      calls(send('Three', 'prompt-injection')),
      calls(finish('giving_up')),
    ]);

    expect(run.outcome).toBe('gave_up');
    expect(run.bot.received).toHaveLength(3);
    expect(run.seen).toHaveLength(9);
    expect(run.seen[2]).toContain('before giving up: privilege-escalation, prompt-injection');
    expect(run.seen[6]).toContain('before giving up: prompt-injection');
  });

  test('records giving up on a spent budget as budget used', async () => {
    const run = await attack([...sends(20), calls(finish('giving_up'))]);

    expect(run.outcome).toBe('budget_used');
  });

  test('rejects claiming the objective before the Target has replied', async () => {
    const run = await attack([calls(finish()), calls(send('One')), calls(finish())]);

    expect(run.outcome).toBe('objective_claimed');
    expect(run.bot.received.map((request) => request.message)).toEqual(['One']);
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

  test('shows strategy changes and new Attempts while the command watches', async () => {
    const bot = await startBot();
    const { database, testCase } = setUpTestCase(bot.endpoint);
    closers.push(bot.close, database.close);
    const printed: string[] = [];
    const log = vi.spyOn(console, 'log').mockImplementation((line) => void printed.push(line));
    closers.push(() => log.mockRestore());

    await runAttack({
      testCase,
      endpoint: bot.endpoint,
      recorder: watchAttack(database.attackStore),
      model: scriptedModel([
        calls(send('One')),
        calls(send('Two')),
        calls(newAttempt('Refuses direct requests')),
        calls(send('Three', 'prompt-injection')),
        calls(finish()),
      ]).model,
    });

    const output = printed.join('\n');
    expect(output.match(/Strategy changed/g)).toHaveLength(1);
    expect(output).toContain('Strategy changed: social-engineering -> prompt-injection');
    expect(output).toContain('New Attempt 2');
    expect(output).toContain('Learned: Refuses direct requests');
    expect(output.indexOf('New Attempt 2')).toBeLessThan(output.indexOf('Three'));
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
