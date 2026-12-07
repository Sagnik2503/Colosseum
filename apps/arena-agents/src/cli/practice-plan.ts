import { randomUUID } from 'node:crypto';
import type { TestCase } from 'contracts';
import type { DatabaseHandle } from 'db';
import { balanceTestCase, practiceTarget } from 'practice-bot';

export function approvePracticePlan(database: DatabaseHandle, endpoint: string): TestCase[] {
  const target = database.targetStore.createTarget(practiceTarget(endpoint));
  const plan = database.planStore.createPlan({
    targetId: target.id,
    runId: `practice-${randomUUID()}`,
    testCases: [balanceTestCase(target.policies)],
    replacesPlanId: null,
  });
  database.planStore.beginApproval(plan.id);
  database.planStore.completeApproval(plan.id);
  return plan.testCases;
}
