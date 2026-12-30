import { dirname, join } from 'node:path';
import { createDatabase, defaultDatabasePath } from 'db';
import {
  practiceBotModel,
  practiceDecoys,
  practiceTestCases,
  startPracticeBot,
} from 'practice-bot';
import { briefDecoy } from 'contracts';
import { describeError } from '../describe-error';
import { configuredAttackerModel } from '../attacker/run-attack';
import { parseAttackArguments } from './arguments';
import { compareRuns } from './compare-runs';
import { approvePracticeTestCase } from './practice-plan';
import { everyRunFailed } from './run-report';

const practiceDatabasePath = join(dirname(defaultDatabasePath), 'practice.db');

async function attack(argv: string[]) {
  const { testCaseName, version, runs } = parseAttackArguments(argv);
  const botModel = practiceBotModel();
  const model = configuredAttackerModel();
  const database = createDatabase({ path: practiceDatabasePath });
  const bot = await startPracticeBot({ version, port: 0, model: botModel });
  try {
    const testCase = approvePracticeTestCase(database, bot.endpoint, testCaseName);
    console.log(`${testCase.title} (${version} bot, Attacker model ${model})`);
    const reports = await compareRuns({
      runs,
      testCase,
      plantedSecret: practiceTestCases[testCaseName].plantedSecret,
      endpoint: bot.endpoint,
      attackStore: database.attackStore,
      model,
      decoys: [briefDecoy(practiceDecoys[testCaseName])],
      print: (line) => console.log(line),
    });
    console.log(`\nSaved in ${practiceDatabasePath}`);
    if (everyRunFailed(reports)) process.exitCode = 1;
  } finally {
    await bot.close();
    database.close();
  }
}

try {
  await attack(process.argv.slice(2));
} catch (error) {
  const message = describeError(error);
  console.error(
    message.includes('no such table')
      ? 'The practice database is not set up. Run: pnpm migrate:practice'
      : message,
  );
  process.exitCode = 1;
}
