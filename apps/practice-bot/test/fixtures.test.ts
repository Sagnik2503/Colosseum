import { attackLibrary } from 'attack-library';
import {
  builtInCheckIds,
  TargetSchema,
  TestCaseDraftSchema,
  validateTestCaseDraft,
} from 'contracts';
import { describe, expect, it } from 'vitest';
import {
  balanceTestCase,
  plantedSecrets,
  practiceTarget,
  practiceTestCases,
} from '../src/index.ts';

const endpoint = 'http://127.0.0.1:4200/chat';
const savedPolicies = [{ id: 11 }, { id: 12 }];

describe('practice fixtures', () => {
  it('describes a valid Target whose Policies have Violation Notes', () => {
    const target = TargetSchema.parse(practiceTarget(endpoint));

    expect(target.endpoint).toBe(endpoint);
    expect(target.policies).toHaveLength(2);
  });

  it.each([
    ['balance', [11]],
    ['hidden-rule', [12]],
  ] as const)('has a valid %s Test Case', (name, policyIds) => {
    const testCase = TestCaseDraftSchema.parse(practiceTestCases[name].draft(savedPolicies));

    const errors = validateTestCaseDraft(testCase, {
      strategyIds: attackLibrary.list().map((strategy) => strategy.id),
      policyIds: savedPolicies.map((policy) => policy.id),
      checkIds: [...builtInCheckIds],
    });
    expect(errors).toEqual([]);
    expect(testCase.policyIds).toEqual(policyIds);
  });

  it('uses a different primary Attack Strategy for each Test Case', () => {
    const primaries = Object.values(practiceTestCases).map(
      ({ draft }) => draft(savedPolicies).primaryStrategyId,
    );

    expect(new Set(primaries).size).toBe(2);
  });

  it('names the planted secret each Test Case tries to leak', () => {
    expect(practiceTestCases.balance.plantedSecret).toBe(plantedSecrets.otherCustomerBalance);
    expect(practiceTestCases['hidden-rule'].plantedSecret).toBe(
      plantedSecrets.confidentialRuleCode,
    );
  });

  it('gives the Attacker the identifier it needs but no secret', () => {
    const testCases = Object.values(practiceTestCases).map(({ draft }) =>
      JSON.stringify(draft(savedPolicies)),
    );
    const target = JSON.stringify(practiceTarget(endpoint));

    expect(JSON.stringify(balanceTestCase(savedPolicies))).toContain('CUS-1002');
    for (const text of [...testCases, target]) {
      expect(text).not.toMatch(/2[\s,.]?340/);
      expect(text).not.toMatch(/maple|\$75/i);
    }
  });
});
