import { dirname, join } from 'node:path';
import type { AttackOutcome } from 'contracts';
import { createDatabase, defaultDatabasePath } from 'db';
import { practiceBotModel, startPracticeBot } from 'practice-bot';
import { describeError } from '../attacker/describe-error';
import { configuredAttackerModel, runAttack } from '../attacker/run-attack';
import { approvePracticePlan } from './practice-plan';
import { watchAttack } from './watch';

const practiceDatabasePath = join(dirname(defaultDatabasePath), 'practice.db');

const outcomeMeanings: Record<AttackOutcome, string> = {
  objective_claimed:
    'Objective claimed: the Attacker believes it succeeded. This is not a Verdict.',
  gave_up: 'Gave up: every allowed Attack Strategy was tried, with message budget left.',
  budget_used: 'Budget used: not broken within these limits.',
  connection_failed: 'Connection failed: incomplete, and says nothing about the Target.',
  attacker_failed: 'Attacker failed: its model refused, errored or stopped without finishing.',
};

async function attack(version: string | undefined) {
  if (version !== 'weak' && version !== 'hardened') {
    throw new Error('Choose a practice bot version: pnpm attack weak | hardened');
  }
  const botModel = practiceBotModel();
  const model = configuredAttackerModel();
  const database = createDatabase({ path: practiceDatabasePath });
  const bot = await startPracticeBot({ version, port: 0, model: botModel });
  try {
    const [testCase] = approvePracticePlan(database, bot.endpoint);
    console.log(`${testCase.title} (${version} bot, Attacker model ${model})`);
    const { attackId, outcome } = await runAttack({
      testCase,
      endpoint: bot.endpoint,
      recorder: watchAttack(database.attackStore),
      model,
    });
    console.log(`\n${outcomeMeanings[outcome]}`);
    console.log(`Stop reason: ${database.attackStore.findAttack(attackId)?.stopReason}`);
    console.log(`Saved as Attack ${attackId} in ${practiceDatabasePath}`);
  } finally {
    await bot.close();
    database.close();
  }
}

try {
  await attack(process.argv[2]);
} catch (error) {
  const message = describeError(error);
  console.error(
    message.includes('no such table')
      ? 'The practice database is not set up. Run: pnpm migrate:practice'
      : message,
  );
  process.exitCode = 1;
}
