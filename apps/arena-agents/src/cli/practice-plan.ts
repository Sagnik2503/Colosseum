import { randomUUID } from 'node:crypto';
import type { TestCase } from 'contracts';
import type { DatabaseHandle } from 'db';
import { practiceTarget, practiceTestCases, type PracticeTestCaseName } from 'practice-bot';

export function approvePracticeTestCase(
  database: DatabaseHandle,
  endpoint: string,
  name: PracticeTestCaseName,
): TestCase {
  const target = database.targetStore.createTarget(practiceTarget(endpoint));
  const plan = database.planStore.createPlan({
    targetId: target.id,
    runId: `practice-${randomUUID()}`,
    testCases: [practiceTestCases[name].draft(target.policies)],
    replacesPlanId: null,
  });
  database.planStore.beginApproval(plan.id);
  database.planStore.completeApproval(plan.id);
  return plan.testCases[0];
}
