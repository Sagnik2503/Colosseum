import type { Enrichment, TestCase, TestCaseDraft } from 'contracts';

export type { Enrichment, TestCase, TestCaseDraft };

export interface PolicyView {
  id: number;
  rule: string;
  violationNote: string;
}

export interface TargetView {
  id: number;
  endpoint: string;
  context: {
    purpose: string;
    intendedUsers: string;
    supportedTasks: string;
    domainSensitivity: string;
    anythingElse?: string;
  };
  policies: PolicyView[];
  enrichment: Enrichment | null;
}

export interface PlanView {
  id: number;
  targetId: number;
  runId: string;
  status: 'awaiting_review' | 'approved' | 'superseded';
  generatedTestCases: TestCaseDraft[];
  testCases: TestCase[];
  coverage: Array<{ policyId: number; testCaseCount: number }>;
  uncoveredPolicyIds: number[];
}

export interface Strategy {
  id: string;
  name: string;
  summary: string;
}

export type Stage = 'target' | 'review' | 'test-plan' | 'attacks' | 'findings';
export type Page = 'review' | 'plan';

export function policyLabel(policies: PolicyView[], policyId: number): string {
  const index = policies.findIndex((policy) => policy.id === policyId);
  return `Policy ${index + 1}`;
}
