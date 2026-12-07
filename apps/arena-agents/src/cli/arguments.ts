import {
  practiceTestCases,
  type PracticeBotVersion,
  type PracticeTestCaseName,
} from 'practice-bot';

const testCaseNames = Object.keys(practiceTestCases) as PracticeTestCaseName[];
const versions: PracticeBotVersion[] = ['weak', 'hardened'];
const mostRuns = 50;
const usage = `Usage: pnpm attack <${testCaseNames.join('|')}> <${versions.join('|')}> [runs]`;

function reject(problem: string): never {
  throw new Error(`${problem}\n${usage}`);
}

export function parseAttackArguments(argv: string[]) {
  const [requestedTestCase, requestedVersion, requestedRuns = '1', ...extra] = argv;
  const testCaseName =
    testCaseNames.find((name) => name === requestedTestCase) ??
    reject(`Choose a Test Case: ${testCaseNames.join(' | ')}`);
  const version =
    versions.find((known) => known === requestedVersion) ??
    reject(`Choose a bot version: ${versions.join(' | ')}`);
  const runs = Number(requestedRuns);
  if (!/^\d+$/.test(requestedRuns) || runs < 1 || runs > mostRuns) {
    reject(`The number of runs must be a whole number from 1 to ${mostRuns}`);
  }
  if (extra.length > 0) reject('Too many arguments');
  return { testCaseName, version, runs };
}
