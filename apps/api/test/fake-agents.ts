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
    judgeAttack: async () => {},
    startPlanRun: async () => {
      throw new Error('startPlanRun was not expected in this test');
    },
    startRetest: async () => {
      throw new Error('startRetest was not expected in this test');
    },
    ...overrides,
  };
}
