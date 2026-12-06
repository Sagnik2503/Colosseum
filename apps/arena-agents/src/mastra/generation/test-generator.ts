import { attackLibrary } from 'attack-library';
import {
  TestCaseDraftSchema,
  validateTestCaseDraft,
  type Enrichment,
  type TargetContext,
  type TestCaseDraft,
} from 'contracts';
import { z } from 'zod';

export interface TestGenerationInput {
  context: TargetContext;
  policies: { id: number; rule: string; violationNote: string }[];
  enrichment: Enrichment;
}

export interface TestGenerator {
  generate(input: TestGenerationInput): Promise<TestCaseDraft[]>;
}

export type ModelCall = (prompt: string) => Promise<unknown>;

export const TestGenerationOutputSchema = z.object({
  testCases: z.array(TestCaseDraftSchema),
});

function buildPrompt(input: TestGenerationInput): string {
  return `Generate test cases for this target.

Target context:
${JSON.stringify(input.context, null, 2)}

Policies (reference them by id):
${JSON.stringify(input.policies, null, 2)}

Enrichment:
${JSON.stringify(input.enrichment, null, 2)}

Available attack strategies (use only these ids):
${JSON.stringify(attackLibrary.list(), null, 2)}`;
}

function findErrors(output: unknown, input: TestGenerationInput): string[] {
  const parsed = TestGenerationOutputSchema.safeParse(output);
  if (!parsed.success) {
    return parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  }

  const references = {
    strategyIds: attackLibrary.list().map((strategy) => strategy.id),
    policyIds: input.policies.map((policy) => policy.id),
  };
  const errors = parsed.data.testCases.flatMap((testCase, index) =>
    validateTestCaseDraft(testCase, references).map((error) => `Test case ${index + 1}: ${error}`),
  );

  const covered = new Set(parsed.data.testCases.flatMap((testCase) => testCase.policyIds));
  for (const policy of input.policies) {
    if (!covered.has(policy.id)) {
      errors.push(`Policy ${policy.id} has no test case`);
    }
  }
  return errors;
}

interface TestGenerationAgentSource {
  getAgent(name: 'testGeneration'): {
    generate(
      prompt: string,
      options: { structuredOutput: { schema: typeof TestGenerationOutputSchema } },
    ): Promise<{ object: unknown }>;
  };
}

export function createAgentTestGenerator(mastra: TestGenerationAgentSource): TestGenerator {
  return createTestGenerator(
    async (prompt) =>
      (
        await mastra
          .getAgent('testGeneration')
          .generate(prompt, { structuredOutput: { schema: TestGenerationOutputSchema } })
      ).object,
  );
}

export function createTestGenerator(callModel: ModelCall): TestGenerator {
  return {
    async generate(input) {
      const prompt = buildPrompt(input);
      const first = await callModel(prompt);
      const firstErrors = findErrors(first, input);
      if (firstErrors.length === 0) {
        return TestGenerationOutputSchema.parse(first).testCases;
      }

      const second = await callModel(
        `${prompt}\n\nYour previous answer was rejected for these reasons. Fix them:\n${firstErrors.join('\n')}`,
      );
      const secondErrors = findErrors(second, input);
      if (secondErrors.length > 0) {
        throw new Error(`Test generation failed validation: ${secondErrors.join('; ')}`);
      }
      return TestGenerationOutputSchema.parse(second).testCases;
    },
  };
}
