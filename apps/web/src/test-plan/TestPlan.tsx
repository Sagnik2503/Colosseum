import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import type { BuiltInCheckId } from 'contracts';
import { api, type ApiResult } from '../api/client.ts';
import { CaseForm } from './CaseForm.tsx';
import { RunPlan } from './RunPlan.tsx';
import { TestCaseDetail } from './TestCaseDetail.tsx';
import {
  checkLabel,
  policyLabel,
  probedLabels,
  type PlanView,
  type Strategy,
  type TargetView,
  type TestCaseDraft,
} from '../api/types.ts';

type PlanResponse = ApiResult<{ plan: PlanView }>;
type Phase = 'loading' | 'empty' | 'generating' | 'ready' | 'load-failed';

function GeneratingPanel() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="pane generating" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <div>
        <p className="generating-title">Generating your test plan</p>
        <p className="generating-note">Drafting test cases for every check. Keep this tab open.</p>
        {seconds >= 15 && (
          <p className="generating-note">
            Still working ({seconds}s). If the first draft misses a check, Colosseum checks it and
            retries once before giving up.
          </p>
        )}
      </div>
    </div>
  );
}

type PolicyFilter = number | BuiltInCheckId | 'all';

function CoverageFilter({
  plan,
  target,
  filter,
  onFilter,
}: {
  plan: PlanView;
  target: TargetView;
  filter: PolicyFilter;
  onFilter: (next: PolicyFilter) => void;
}) {
  const everything = [...plan.checkCoverage, ...plan.coverage];
  const covered = everything.filter((entry) => entry.testCaseCount > 0).length;
  const uncovered = [
    ...plan.checkCoverage
      .filter((entry) => entry.testCaseCount === 0)
      .map((entry) => checkLabel(entry.checkId)),
    ...plan.uncoveredPolicyIds.map((id) => policyLabel(target.policies, id)),
  ];
  const selectedPolicy =
    filter === 'all' ? null : target.policies.find((policy) => policy.id === filter);

  return (
    <section className="coverage" aria-label="Check coverage">
      <div className="filter-bar">
        <button
          type="button"
          className="filter"
          aria-pressed={filter === 'all'}
          onClick={() => onFilter('all')}
        >
          All cases <span className="filter-count">{plan.testCases.length}</span>
        </button>
        {plan.checkCoverage.map((entry) => (
          <button
            key={entry.checkId}
            type="button"
            className={`filter${entry.testCaseCount === 0 ? ' is-empty' : ''}`}
            aria-pressed={filter === entry.checkId}
            onClick={() => onFilter(entry.checkId)}
          >
            {checkLabel(entry.checkId)} <span className="filter-count">{entry.testCaseCount}</span>
          </button>
        ))}
        {plan.coverage.map((entry) => (
          <button
            key={entry.policyId}
            type="button"
            className={`filter${entry.testCaseCount === 0 ? ' is-empty' : ''}`}
            aria-pressed={filter === entry.policyId}
            onClick={() => onFilter(entry.policyId)}
          >
            {policyLabel(target.policies, entry.policyId)}{' '}
            <span className="filter-count">{entry.testCaseCount}</span>
          </button>
        ))}
      </div>
      <p className="coverage-line">
        {selectedPolicy
          ? selectedPolicy.rule
          : `${covered} of ${everything.length} checks have a test case.`}
      </p>
      {uncovered.length > 0 && (
        <p className="notice notice-warn" role="status">
          {uncovered.join(', ')} {uncovered.length === 1 ? 'has' : 'have'} no test case, so{' '}
          {uncovered.length === 1 ? 'it' : 'they'} will not be tested. Add a test case before you
          approve.
        </p>
      )}
    </section>
  );
}

export function TestPlan({
  target,
  onApprovalChange,
}: {
  target: TargetView;
  onApprovalChange: (approved: boolean) => void;
}) {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>('loading');
  const [plan, setPlan] = useState<PlanView | null>(null);
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmingRegenerate, setConfirmingRegenerate] = useState(false);
  const [approving, setApproving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [filter, setFilter] = useState<PolicyFilter>('all');
  const [savedNote, setSavedNote] = useState(false);

  const applyPlan = useCallback((next: PlanView) => {
    setPlan(next);
  }, []);

  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.listStrategies(), api.getPlan(target.id)])
      .then(([strategyResult, planResult]) => {
        if (cancelled) {
          return;
        }
        if (!strategyResult.ok) {
          setMessage(strategyResult.message);
          setPhase('load-failed');
          return;
        }
        setStrategies(strategyResult.data.strategies);
        if (planResult.ok) {
          applyPlan(planResult.data.plan);
          setPhase('ready');
        } else if (planResult.code === 'no_plan') {
          setPhase('empty');
        } else {
          setMessage(planResult.message);
          setPhase('load-failed');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMessage('The test plan could not be loaded. Check your connection, then try again.');
          setPhase('load-failed');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [target.id, applyPlan, loadAttempt]);

  async function generate(regenerate: boolean) {
    const previous = plan;
    setMessage(null);
    setConfirmingRegenerate(false);
    setPhase('generating');
    const result: PlanResponse = regenerate
      ? await api.regeneratePlan(target.id)
      : await api.generatePlan(target.id);
    if (result.ok) {
      applyPlan(result.data.plan);
      setPhase('ready');
      return;
    }
    setMessage(result.message);
    setPhase(previous ? 'ready' : 'empty');
  }

  async function saveChange(request: Promise<PlanResponse>): Promise<PlanResponse> {
    const result = await request;
    if (result.ok) {
      applyPlan(result.data.plan);
      setMessage(null);
      setSavedNote(true);
    }
    return result;
  }

  async function approve() {
    setApproving(true);
    setMessage(null);
    const result = await api.approvePlan(target.id);
    setApproving(false);
    if (result.ok) {
      applyPlan(result.data.plan);
    } else {
      setMessage(result.message);
    }
  }

  const approved = plan?.status === 'approved';

  useEffect(() => {
    if (plan) {
      onApprovalChange(plan.status === 'approved');
    }
  }, [plan, onApprovalChange]);
  const canGenerate = (target.enrichment?.attackObjectives.length ?? 0) > 0;
  const visibleCases =
    plan?.testCases.filter(
      (testCase) =>
        filter === 'all' ||
        (typeof filter === 'number'
          ? testCase.policyIds.includes(filter)
          : testCase.checkIds.includes(filter)),
    ) ?? [];
  const selected = visibleCases.find((testCase) => testCase.id === selectedId) ?? visibleCases[0];
  const strategyName = (id: string) =>
    strategies.find((strategy) => strategy.id === id)?.name ?? id;

  function chooseCase(id: number) {
    setSelectedId(id);
    setAdding(false);
  }

  const status =
    plan && phase === 'ready'
      ? approved
        ? 'Approved'
        : savedNote
          ? 'Awaiting your review. Changes saved.'
          : 'Awaiting your review'
      : null;

  return (
    <>
      <header className="page-head">
        <div>
          <div className="title-row">
            <h1>Test plan</h1>
            {status && (
              <p className={`status-line${approved ? ' is-approved' : ''}`} role="status">
                {status}
              </p>
            )}
          </div>
          <p className="lede">
            {approved
              ? 'Run the whole plan, or pick one test case and enter the arena.'
              : 'Fix anything that looks wrong, then approve. Nothing runs until you do.'}
          </p>
        </div>
        {phase === 'ready' && plan && !approved && (
          <div className="button-row">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={approving}
              onClick={() => setConfirmingRegenerate(true)}
            >
              Regenerate
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={approving || plan.testCases.length === 0}
              onClick={() => void approve()}
            >
              {approving ? 'Approving...' : 'Approve plan'}
            </button>
          </div>
        )}
      </header>

      {phase === 'loading' && <p className="muted">Loading test plan...</p>}

      {phase === 'load-failed' && (
        <div className="notice notice-error" role="alert">
          <p>{message}</p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setPhase('loading');
              setMessage(null);
              setLoadAttempt((attempt) => attempt + 1);
            }}
          >
            Try again
          </button>
        </div>
      )}

      {phase === 'empty' && (
        <section className="pane state-pane" aria-label="Test plan">
          <h2>No test plan yet</h2>
          <p className="lede">
            Colosseum drafts test cases for every check, and for each decoy you planted.
          </p>
          {message && (
            <div className="notice notice-error" role="alert">
              <p>{message}</p>
            </div>
          )}
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canGenerate}
            onClick={() => void generate(false)}
          >
            {message ? 'Try again' : 'Generate test plan'}
          </button>
          {!canGenerate && (
            <p className="field-hint">
              Inferred context is missing. Go back to Review and try it again.
            </p>
          )}
        </section>
      )}

      {phase === 'generating' && <GeneratingPanel />}

      {phase === 'ready' && plan && (
        <>
          {message && (
            <div className="notice notice-error" role="alert">
              <p>{message}</p>
            </div>
          )}

          {confirmingRegenerate && (
            <div className="confirm-bar" role="alert">
              <p>
                Regenerate the plan? The current plan and your edits are kept as superseded, and a
                new draft replaces it here.
              </p>
              <div className="button-row">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void generate(true)}
                >
                  Regenerate plan
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setConfirmingRegenerate(false)}
                >
                  Keep current plan
                </button>
              </div>
            </div>
          )}

          {approved && <RunPlan targetId={target.id} />}

          <CoverageFilter plan={plan} target={target} filter={filter} onFilter={setFilter} />

          <div className="plan-grid">
            <nav className="case-rail" aria-label="Test cases">
              {visibleCases.length === 0 && (
                <p className="muted small rail-empty">
                  {plan.testCases.length === 0
                    ? 'This plan has no test cases. Add one or regenerate the plan.'
                    : 'No test cases probe this yet.'}
                </p>
              )}
              <ol className="case-list" key={String(filter)}>
                {visibleCases.map((testCase, index) => (
                  <li key={testCase.id} style={{ animationDelay: `${Math.min(index, 8) * 30}ms` }}>
                    <button
                      type="button"
                      className="case-row"
                      aria-current={!adding && selected?.id === testCase.id ? 'true' : undefined}
                      onClick={() => chooseCase(testCase.id)}
                    >
                      <span className="case-row-title">{testCase.title}</span>
                      <span className="case-row-meta">
                        {strategyName(testCase.primaryStrategyId)}
                        {' · '}
                        {probedLabels(target.policies, testCase).join(', ')}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
              {!approved && (
                <button
                  type="button"
                  className="btn btn-dashed"
                  aria-pressed={adding}
                  onClick={() => setAdding(true)}
                >
                  Add a test case
                </button>
              )}
            </nav>

            <div className="case-pane">
              {adding && !approved ? (
                <section className="pane" aria-label="New test case">
                  <h2>New test case</h2>
                  <CaseForm
                    policies={target.policies}
                    enabledChecks={target.builtInChecks}
                    strategies={strategies}
                    initial={null}
                    submitLabel="Add test case"
                    onSubmit={async (draft: TestCaseDraft) => {
                      const result = await saveChange(api.addCase(target.id, draft));
                      if (result.ok) {
                        const added = result.data.plan.testCases.at(-1);
                        setFilter('all');
                        setSelectedId(added?.id ?? null);
                        setAdding(false);
                      }
                      return result;
                    }}
                    onCancel={() => setAdding(false)}
                  />
                </section>
              ) : selected ? (
                <TestCaseDetail
                  key={selected.id}
                  testCase={selected}
                  policies={target.policies}
                  enabledChecks={target.builtInChecks}
                  strategies={strategies}
                  locked={approved}
                  onUpdate={(caseId, draft) => saveChange(api.updateCase(target.id, caseId, draft))}
                  onDelete={(caseId) => saveChange(api.deleteCase(target.id, caseId))}
                  onEnterArena={async (caseId) => {
                    const result = await api.startMatch(target.id, caseId);
                    if (result.ok) {
                      navigate(`/target/${target.id}/attacks/${result.data.attackId}`);
                    }
                    return result;
                  }}
                />
              ) : (
                <p className="muted pane">Pick a test case to read it here.</p>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
