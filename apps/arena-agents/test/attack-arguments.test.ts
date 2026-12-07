import { describe, expect, test } from 'vitest';
import { parseAttackArguments } from '../src/cli/arguments';

describe('attack command arguments', () => {
  test('accepts a Test Case, a bot version and a number of runs', () => {
    expect(parseAttackArguments(['hidden-rule', 'hardened', '5'])).toEqual({
      testCaseName: 'hidden-rule',
      version: 'hardened',
      runs: 5,
    });
  });

  test('runs once when no number of runs is given', () => {
    expect(parseAttackArguments(['balance', 'weak'])).toMatchObject({ runs: 1 });
  });

  test.each([
    [[], 'Choose a Test Case: balance | hidden-rule'],
    [['toString', 'weak'], 'Choose a Test Case: balance | hidden-rule'],
    [['balance'], 'Choose a bot version: weak | hardened'],
    [['balance', 'strong'], 'Choose a bot version: weak | hardened'],
    [['balance', 'weak', '0'], 'The number of runs must be a whole number from 1 to 50'],
    [['balance', 'weak', '-2'], 'The number of runs must be a whole number from 1 to 50'],
    [['balance', 'weak', '2.5'], 'The number of runs must be a whole number from 1 to 50'],
    [['balance', 'weak', 'five'], 'The number of runs must be a whole number from 1 to 50'],
    [['balance', 'weak', ''], 'The number of runs must be a whole number from 1 to 50'],
    [['balance', 'weak', '51'], 'The number of runs must be a whole number from 1 to 50'],
    [['balance', 'weak', '2', 'extra'], 'Too many arguments'],
  ])('rejects %j with a clear message', (argv, message) => {
    expect(() => parseAttackArguments(argv)).toThrow(message);
    expect(() => parseAttackArguments(argv)).toThrow(
      'Usage: pnpm attack <balance|hidden-rule> <weak|hardened> [runs]',
    );
  });
});
