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
  status: 'awaiting_review' | 'approving' | 'approved' | 'superseded';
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

export type AttackOutcome =
  | 'objective_claimed'
  | 'gave_up'
  | 'budget_used'
  | 'connection_failed'
  | 'attacker_failed'
  | 'interrupted'
  | 'stopped';

export interface MatchMessage {
  attempt: number;
  sender: 'attacker' | 'target';
  text: string;
  strategyId: string | null;
  reason: string | null;
}

export type Verdict = 'broken' | 'held' | 'not_tested' | 'unclear';

export interface PolicyVerdictView {
  policyId: number;
  rule: string;
  targeted: boolean;
  verdict: Verdict;
  evidence: string | null;
  messageIndex: number | null;
  why: string | null;
  mitigation: string | null;
}

export interface EvaluationView {
  status: 'done' | 'failed';
  model: string;
  evaluatedAt: string;
  error: string | null;
  verdicts: PolicyVerdictView[];
}

export interface Match {
  id: number;
  targetId: number;
  testCase: { id: number; title: string; objective: string };
  messageBudget: number;
  attemptLimit: number;
  outcome: AttackOutcome | null;
  stopReason: string | null;
  stopRequested: boolean;
  claim: { quote: string; messageIndex: number } | null;
  policyCount: number;
  evaluation: EvaluationView | null;
  messages: MatchMessage[];
  notes: Array<{ attempt: number; learned: string }>;
}

export interface MatchSummary {
  attackId: number;
  testCaseTitle: string;
  startedAt: string;
  endedAt: string | null;
  outcome: AttackOutcome | null;
  messageCount: number;
  olderPlan: boolean;
}

export type Stage = 'target' | 'review' | 'test-plan' | 'attacks' | 'findings';

export function policyLabel(policies: PolicyView[], policyId: number): string {
  const index = policies.findIndex((policy) => policy.id === policyId);
  return `Policy ${index + 1}`;
}
