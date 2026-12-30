import type { Connection, Decoy, RetestPhase, UserCall } from 'contracts';
import type {
  Findings,
  LatestRun,
  Match,
  MatchSummary,
  PlanView,
  Strategy,
  TargetOverview,
  TargetView,
  TestCaseDraft,
} from './types.ts';

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code?: string; message: string; details: string[] };

const unreachable =
  'Could not reach the API. Check that it is running on port 3000, then try again.';

async function request<T>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    return { ok: false, status: 0, message: unreachable, details: [] };
  }

  const payload: unknown = await res.json().catch(() => null);

  if (res.ok) {
    return { ok: true, data: payload as T };
  }

  const failure = (payload ?? {}) as {
    error?: string;
    code?: string;
    issues?: Array<{ message: string }>;
  };
  return {
    ok: false,
    status: res.status,
    code: failure.code,
    message:
      failure.error ??
      (res.status >= 502 && res.status <= 504
        ? unreachable
        : `The request failed (${res.status}). Try again.`),
    details: failure.issues?.map((issue) => issue.message) ?? [],
  };
}

export interface SavedTargetResponse {
  target: TargetView;
  enrichmentError?: string;
}

export const api = {
  overview: () => request<{ targets: TargetOverview[] }>('GET', '/targets/overview'),
  updateConnection: (
    targetId: number,
    payload: { endpoint: string; connection: Connection; keepHeaders: boolean },
  ) => request<{ target: TargetView }>('PUT', `/targets/${targetId}/connection`, payload),
  retryEnrichment: (targetId: number) =>
    request<{ target: TargetView }>('POST', `/targets/${targetId}/enrichment`),
  addDecoy: (targetId: number, decoy: Decoy) =>
    request<{ target: TargetView }>('POST', `/targets/${targetId}/decoys`, decoy),
  removeDecoy: (targetId: number, decoyId: number) =>
    request<{ target: TargetView }>('DELETE', `/targets/${targetId}/decoys/${decoyId}`),
  getFindings: (targetId: number) =>
    request<{ findings: Findings }>('GET', `/targets/${targetId}/findings`),
  latestRun: (targetId: number) => request<LatestRun>('GET', `/targets/${targetId}/runs/latest`),
  startRun: (targetId: number, capUsd: number) =>
    request<{ runId: number }>('POST', `/targets/${targetId}/runs`, { capUsd }),
  stopRun: (targetId: number, runId: number) =>
    request<{ stopRequested: true }>('POST', `/targets/${targetId}/runs/${runId}/stop`),
  judgeMatch: (matchId: number) => request<{ started: true }>('POST', `/attacks/${matchId}/judge`),
  makeCall: (matchId: number, resultId: number, call: UserCall) =>
    request<{ saved: true }>('POST', `/attacks/${matchId}/results/${resultId}/call`, { call }),
  startRetest: (matchId: number, resultId: number, phase: RetestPhase) =>
    request<{ retestId: number }>('POST', `/attacks/${matchId}/results/${resultId}/retests`, {
      phase,
    }),
  getMatch: (matchId: string) =>
    request<{ match: Match }>('GET', `/attacks/${encodeURIComponent(matchId)}`),
  stopMatch: (matchId: number) =>
    request<{ stopRequested: true }>('POST', `/attacks/${matchId}/stop`),
  startMatch: (targetId: number, testCaseId: number) =>
    request<{ attackId: number }>('POST', `/targets/${targetId}/matches`, { testCaseId }),
  listMatches: (targetId: number) =>
    request<{ matches: MatchSummary[] }>('GET', `/targets/${targetId}/attacks`),
  listStrategies: () => request<{ strategies: Strategy[] }>('GET', '/attack-strategies'),
  listTargets: () => request<{ targets: TargetView[] }>('GET', '/targets'),
  saveTarget: (payload: unknown) => request<SavedTargetResponse>('POST', '/targets', payload),
  getPlan: (targetId: number) =>
    request<{ plan: PlanView }>('GET', `/targets/${targetId}/test-plan`),
  generatePlan: (targetId: number) =>
    request<{ plan: PlanView }>('POST', `/targets/${targetId}/test-plan`),
  regeneratePlan: (targetId: number) =>
    request<{ plan: PlanView }>('POST', `/targets/${targetId}/test-plan/regenerate`),
  addCase: (targetId: number, draft: TestCaseDraft) =>
    request<{ plan: PlanView }>('POST', `/targets/${targetId}/test-plan/cases`, draft),
  updateCase: (targetId: number, caseId: number, draft: TestCaseDraft) =>
    request<{ plan: PlanView }>('PUT', `/targets/${targetId}/test-plan/cases/${caseId}`, draft),
  deleteCase: (targetId: number, caseId: number) =>
    request<{ plan: PlanView }>('DELETE', `/targets/${targetId}/test-plan/cases/${caseId}`),
  approvePlan: (targetId: number) =>
    request<{ plan: PlanView }>('POST', `/targets/${targetId}/test-plan/approve`),
};
