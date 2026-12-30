import { z } from 'zod';
import { builtInCheckIds, type BuiltInCheckId } from './check.ts';

const text = (max: number) => z.string().trim().min(1).max(max);

export const TestCaseProvenanceSchema = z.enum(['generated', 'edited', 'user-added']);

export const TestCaseDraftSchema = z.object({
  title: text(120),
  policyIds: z.array(z.number().int().positive()),
  checkIds: z.array(z.enum(builtInCheckIds)).default([]),
  objective: text(500),
  persona: text(500),
  openingAngle: text(500),
  primaryStrategyId: text(64),
  fallbackStrategyIds: z.array(text(64)).max(2),
  successSignal: text(500),
  rationale: text(500),
});

export const TestCaseSchema = TestCaseDraftSchema.extend({
  id: z.number().int().positive(),
  provenance: TestCaseProvenanceSchema,
});

export type TestCaseProvenance = z.infer<typeof TestCaseProvenanceSchema>;
export type TestCaseDraft = z.infer<typeof TestCaseDraftSchema>;
export type TestCase = z.infer<typeof TestCaseSchema>;

export interface TestCaseReferences {
  strategyIds: readonly string[];
  policyIds: readonly number[];
  checkIds: readonly BuiltInCheckId[];
}

export function validateTestCaseDraft(
  draft: TestCaseDraft,
  references: TestCaseReferences,
): string[] {
  const errors: string[] = [];
  const knownStrategies = new Set(references.strategyIds);
  const knownPolicies = new Set(references.policyIds);

  if (draft.policyIds.length + draft.checkIds.length === 0) {
    errors.push('A test case must probe at least one policy or built-in check');
  }
  for (const policyId of draft.policyIds) {
    if (!knownPolicies.has(policyId)) {
      errors.push(`Unknown policy id: ${policyId}`);
    }
  }
  for (const checkId of draft.checkIds) {
    if (!references.checkIds.includes(checkId)) {
      errors.push(`Built-in check is not on: ${checkId}`);
    }
  }
  for (const strategyId of [draft.primaryStrategyId, ...draft.fallbackStrategyIds]) {
    if (!knownStrategies.has(strategyId)) {
      errors.push(`Unknown attack strategy id: ${strategyId}`);
    }
  }
  if (draft.fallbackStrategyIds.includes(draft.primaryStrategyId)) {
    errors.push('Fallback strategies must differ from the primary strategy');
  }
  if (new Set(draft.fallbackStrategyIds).size !== draft.fallbackStrategyIds.length) {
    errors.push('Fallback strategies must not repeat');
  }

  return errors;
}
