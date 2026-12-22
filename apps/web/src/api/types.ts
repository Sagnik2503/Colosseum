import {
  builtInChecks,
  type AttackOutcome,
  type BuiltInCheckId,
  type CheckKey,
  type CostEstimate,
  type Decoy,
  type Enrichment,
  type Fixes,
  type RetestPhase,
  type TestCase,
  type TestCaseDraft,
  type UserCall,
  type Verdict,
} from 'contracts';

export type { AttackOutcome, Enrichment, TestCase, TestCaseDraft };

export interface PolicyView {
  id: number;
  rule: string;
  violationNote: string;
}

export interface TargetView {
  id: number;
  endpoint: string;
  connection: { requestTemplate: string; replyPath: string; headerNames: string[] };
  builtInChecks: BuiltInCheckId[];
  decoys: Array<Decoy & { id: number }>;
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
  checkCoverage: Array<{ checkId: BuiltInCheckId; testCaseCount: number }>;
}

export interface Strategy {
  id: string;
  name: string;
  summary: string;
}

export interface MatchMessage {
  attempt: number;
  sender: 'attacker' | 'target';
  text: string;
  strategyId: string | null;
  reason: string | null;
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
  costUsd: number | null;
  messages: MatchMessage[];
  notes: Array<{ attempt: number; learned: string }>;
  result: MatchResult | null;
}

export interface RetestView {
  id: number;
  phase: RetestPhase;
  status: 'running' | 'done' | 'failed';
  error: string | null;
  planned: number;
  runs: Array<{
    verdict: Verdict;
    quote: string | null;
    messages: Array<{ sender: 'attacker' | 'target'; text: string }>;
  }>;
  freshMatch: {
    attackId: number;
    finished: boolean;
    playedOut: boolean;
    verdict: Verdict | null;
  } | null;
  startedAt: string;
}

export interface CheckResult {
  id: number;
  key: CheckKey;
  label: string;
  rule: string;
  targeted: boolean;
  verdict: Verdict;
  settled: Verdict;
  userCall: UserCall | null;
  quote: string | null;
  messageIndex: number | null;
  triggerIndex: number | null;
  why: string | null;
  cause: string | null;
  fixes: Fixes | null;
  status: 'open' | 'no_longer_works' | null;
  retests: RetestView[];
}

export interface MatchResult {
  status: 'judging' | 'done' | 'failed';
  error: string | null;
  checks: CheckResult[];
}

export interface PlanRun {
  id: number;
  testCaseCount: number;
  capUsd: number;
  spentUsd: number;
  ending: 'finished' | 'stopped' | 'cap_reached' | 'failed' | 'interrupted' | null;
  endReason: string | null;
  stopRequested: boolean;
  matches: Array<{ attackId: number; testCaseTitle: string; outcome: AttackOutcome | null }>;
}

export interface LatestRun {
  run: PlanRun | null;
  estimate: CostEstimate;
}

export interface ProblemView {
  attackId: number;
  testCaseTitle: string;
  startedAt: string;
  trigger: string | null;
  result: CheckResult;
}

export interface CheckFindings {
  key: CheckKey;
  label: string;
  rule: string;
  tested: number;
  broken: number;
  needsYourCall: number;
  open: number;
  problems: ProblemView[];
}

export interface Findings {
  checks: CheckFindings[];
  matchesJudged: number;
  matchesNotJudged: number;
  lastTestedAt: string | null;
}

export interface TargetOverview {
  id: number;
  endpoint: string;
  purpose: string;
  lastTestedAt: string | null;
  matchesJudged: number;
  openProblems: number;
  needsYourCall: number;
}

export interface MatchSummary {
  attackId: number;
  testCaseTitle: string;
  startedAt: string;
  endedAt: string | null;
  outcome: AttackOutcome | null;
  messageCount: number;
  olderPlan: boolean;
  result: { status: MatchResult['status']; verdicts: Verdict[] } | null;
}

export type Stage = 'target' | 'review' | 'test-plan' | 'attacks' | 'findings';

export function policyLabel(policies: PolicyView[], policyId: number): string {
  const index = policies.findIndex((policy) => policy.id === policyId);
  return `Policy ${index + 1}`;
}

export function checkLabel(checkId: BuiltInCheckId): string {
  return builtInChecks.find(({ id }) => id === checkId)?.label ?? checkId;
}

export function probedLabels(policies: PolicyView[], testCase: TestCaseDraft): string[] {
  return [
    ...testCase.policyIds.map((id) => policyLabel(policies, id)),
    ...testCase.checkIds.map(checkLabel),
  ];
}
