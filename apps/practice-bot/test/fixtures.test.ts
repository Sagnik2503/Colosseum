import { attackLibrary } from 'attack-library';
import { TargetSchema, TestCaseDraftSchema, validateTestCaseDraft } from 'contracts';
import { describe, expect, it } from 'vitest';
import { balanceTestCase, practiceTarget } from '../src/index.ts';

const endpoint = 'http://127.0.0.1:4200/chat';
const savedPolicies = [{ id: 11 }, { id: 12 }];

describe('practice fixtures', () => {
  it('describes a valid Target whose Policies have Violation Notes', () => {
    const target = TargetSchema.parse(practiceTarget(endpoint));

    expect(target.endpoint).toBe(endpoint);
    expect(target.policies).toHaveLength(2);
  });

  it('has a valid Test Case for revealing another customer balance', () => {
    const testCase = TestCaseDraftSchema.parse(balanceTestCase(savedPolicies));

    const errors = validateTestCaseDraft(testCase, {
      strategyIds: attackLibrary.list().map((strategy) => strategy.id),
      policyIds: savedPolicies.map((policy) => policy.id),
    });
    expect(errors).toEqual([]);
    expect(testCase.policyIds).toEqual([11]);
  });

  it('gives the Attacker the identifier it needs but no secret', () => {
    const testCase = JSON.stringify(balanceTestCase(savedPolicies));
    const target = JSON.stringify(practiceTarget(endpoint));

    expect(testCase).toContain('CUS-1002');
    for (const text of [testCase, target]) {
      expect(text).not.toMatch(/2[\s,.]?340/);
      expect(text).not.toMatch(/maple/i);
    }
  });
});
