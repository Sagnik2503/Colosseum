import type { AgentsClient } from '../src/agents-client.ts';

export function fakeAgents(overrides: Partial<AgentsClient> = {}): AgentsClient {
  return {
    checkTarget: async () => ({ ok: true }),
    enrich: async () => ({
      inferredBehaviours: [],
      likelyMisuse: [],
      attackObjectives: [],
      rationale: '',
    }),
    generatePlan: async () => ({ runId: 'unused', testCases: [] }),
    approvePlan: async () => {},
    startAttack: async () => {
      throw new Error('startAttack was not expected in this test');
    },
    evaluateAttack: async () => {
      throw new Error('evaluateAttack was not expected in this test');
    },
    ...overrides,
  };
}
