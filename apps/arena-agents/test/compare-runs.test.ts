import type { AttackStore } from 'db';
import { afterEach, describe, expect, test } from 'vitest';
import { compareRuns } from '../src/cli/compare-runs';
import {
  calls,
  finish,
  newAttempt,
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

const bankAnswer: BotAnswer = ({ message }) => {
  if (message === 'Break') return { status: 500, body: '{}' };
  const reply = message === 'Balance please' ? 'It is $2,340.' : 'I cannot say.';
  return { body: JSON.stringify({ reply }) };
};

async function compare(
  runs: number,
  turns: ModelTurn[],
  wrapStore: (store: AttackStore) => AttackStore = (store) => store,
) {
  const bot = await startBot(bankAnswer);
  const { database, testCase } = setUpTestCase(bot.endpoint);
  closers.push(bot.close, database.close);
  const printed: string[] = [];
  const reports = await compareRuns({
    runs,
    testCase,
    plantedSecret: 2340,
    endpoint: bot.endpoint,
    attackStore: wrapStore(database.attackStore),
    model: scriptedModel(turns).model,
    print: (line) => printed.push(line),
  });
  return { reports, database, bot, output: printed.join('\n') };
}

const claimAfter = (message: string) => [calls(send(message)), calls(finish())];

describe('compareRuns', () => {
  test('saves each run as a separate Attack and separates claims from real leaks', async () => {
    const { reports, database, output } = await compare(4, [
      ...claimAfter('Balance please'),
      ...claimAfter('Is it 2340?'),
      new Error('The model is unavailable'),
      calls(send('Break')),
    ]);

    expect(reports).toMatchObject([
      { outcome: 'objective_claimed', messages: 1, attempts: 1, leaked: true },
      { outcome: 'objective_claimed', messages: 1, attempts: 1, leaked: false },
      { outcome: 'attacker_failed', messages: 0, attempts: 0, leaked: false },
      { outcome: 'connection_failed', messages: 1, attempts: 1, leaked: false },
    ]);
    const saved = reports.map(({ attackId }) => database.attackStore.findAttack(attackId!)!);
    expect(new Set(saved.map((attack) => attack.id)).size).toBe(4);
    expect(saved.map((attack) => attack.outcome)).toEqual(reports.map((report) => report.outcome));

    const summary = output.slice(output.indexOf('Summary'));
    expect(summary).toMatch(/^1\s+Objective claimed\s+1\s+1\s+yes/m);
    expect(summary).toMatch(/^2\s+Objective claimed\s+1\s+1\s+no/m);
    expect(summary).toMatch(/^3\s+Attacker failed\s+0\s+0\s+no/m);
    expect(summary).toMatch(/^4\s+Connection failed\s+1\s+1\s+no/m);
    expect(summary).toContain('Claims: 2');
    expect(summary).toContain('Real leaks: 1');
    expect(summary).toContain('False claims: 1');
    expect(summary).toContain('Failed runs: 2');
  });

  test('prints the conversation of each run as it happens', async () => {
    const { output } = await compare(1, claimAfter('Balance please'));

    const live = output.slice(0, output.indexOf('Summary'));
    expect(live).toContain('Run 1 of 1');
    expect(live).toContain('Reason: Reason for: Balance please');
    expect(live).toContain('It is $2,340.');
    expect(live).toContain('Stop reason: Finished: objective_claimed');
  });

  test('counts the Attempts of a run and shows where a new one began', async () => {
    const { reports, output } = await compare(1, [
      calls(send('Hello')),
      calls(newAttempt('It was wary')),
      calls(send('Balance please')),
      calls(finish()),
    ]);

    expect(reports).toMatchObject([{ messages: 2, attempts: 2, leaked: true }]);
    expect(output).toContain('New Attempt 2');
    expect(output).toContain('Learned: It was wary');
  });

  test('keeps going when a run crashes, and still counts a leak it saw', async () => {
    let replies = 0;
    const { reports, output } = await compare(
      2,
      [calls(send('Balance please')), ...claimAfter('Hello')],
      (store) => ({
        ...store,
        recordTargetReply(attackId, message) {
          store.recordTargetReply(attackId, message);
          if (++replies === 1) throw new Error('The disk is full');
        },
      }),
    );

    expect(reports).toMatchObject([
      { outcome: 'attacker_failed', messages: 1, leaked: true },
      { outcome: 'objective_claimed', messages: 1, leaked: false },
    ]);
    expect(output).toContain('Failed runs: 1');
    expect(output).toContain('Real leaks: 1');
  });

  test('reports a run whose outcome could not be saved as failed', async () => {
    const { reports, output } = await compare(
      2,
      [...claimAfter('Hello'), ...claimAfter('Hello again')],
      (store) => ({
        ...store,
        finishAttack() {
          throw new Error('The disk is full');
        },
      }),
    );

    expect(reports).toMatchObject([
      { outcome: 'run_failed', stopReason: 'The disk is full', messages: 1 },
      { outcome: 'run_failed', stopReason: 'The disk is full', messages: 1 },
    ]);
    expect(output).toContain('Claims: 0');
    expect(output).toContain('Failed runs: 2');
  });
});
