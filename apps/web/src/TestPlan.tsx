import { useCallback, useEffect, useState } from 'react';
import { api, type ApiResult } from './api.ts';
import { CaseForm } from './CaseForm.tsx';
import { TestCaseCard } from './TestCaseCard.tsx';
import {
  policyLabel,
  type PlanView,
  type Strategy,
  type TargetView,
  type TestCaseDraft,
} from './types.ts';

type PlanResponse = ApiResult<{ plan: PlanView }>;
type Phase = 'loading' | 'empty' | 'generating' | 'ready' | 'load-failed';

function GeneratingPanel() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="generating" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <div>
        <p className="generating-title">Generating your test plan</p>
        <p className="generating-note">
          Colosseum is reading your policies and inferred context and drafting test cases. Keep this
          tab open.
        </p>
        {seconds >= 15 && (
          <p className="generating-note">
            Still working ({seconds}s). If the first draft misses a policy, Colosseum checks it and
            retries once before giving up.
          </p>
        )}
      </div>
    </div>
  );
}

function CoverageStrip({ plan, target }: { plan: PlanView; target: TargetView }) {
  const covered = plan.coverage.filter((entry) => entry.testCaseCount > 0).length;
  const uncovered = plan.uncoveredPolicyIds;

  return (
    <div className="coverage">
      <p className="coverage-summary">
        {covered} of {plan.coverage.length} policies covered
      </p>
      <ul className="coverage-strip" aria-label="Policy coverage">
        {plan.coverage.map((entry) => {
          const policy = target.policies.find((candidate) => candidate.id === entry.policyId);
          const isCovered = entry.testCaseCount > 0;
          return (
            <li
              key={entry.policyId}
              className={`coverage-segment ${isCovered ? 'is-covered' : 'is-uncovered'}`}
            >
              <span className="coverage-name">{policyLabel(target.policies, entry.policyId)}</span>
              <span className="coverage-rule">{policy?.rule}</span>
              <span className="coverage-count">
                {isCovered
                  ? `${entry.testCaseCount} test ${entry.testCaseCount === 1 ? 'case' : 'cases'}`
                  : 'No test cases'}
              </span>
            </li>
          );
        })}
      </ul>
      {uncovered.length > 0 && (
        <p className="notice notice-warn" role="status">
          {uncovered.map((id) => policyLabel(target.policies, id)).join(', ')}{' '}
          {uncovered.length === 1 ? 'has' : 'have'} no test case, so{' '}
          {uncovered.length === 1 ? 'it' : 'they'} will not be tested. Add a test case before you
          start attacks.
        </p>
      )}
    </div>
  );
}

export function TestPlan({
  target,
  onApproved,
}: {
  target: TargetView;
  onApproved: (approved: boolean) => void;
}) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [plan, setPlan] = useState<PlanView | null>(null);
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmingRegenerate, setConfirmingRegenerate] = useState(false);
  const [approving, setApproving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [savedNote, setSavedNote] = useState(false);

  const applyPlan = useCallback(
    (next: PlanView) => {
      setPlan(next);
      onApproved(next.status === 'approved');
    },
    [onApproved],
  );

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
  const canGenerate = target.enrichment !== null;

  return (
    <section className="panel test-plan" aria-label="Test plan">
      <div className="section-head">
        <h2>Test plan</h2>
        {plan && phase !== 'generating' && (
          <span className={`badge ${approved ? 'badge-ok' : 'badge-pending'}`}>
            {approved ? 'Approved' : 'Awaiting your review'}
          </span>
        )}
        {savedNote && !approved && phase === 'ready' && (
          <span className="saved-note" role="status">
            Changes saved
          </span>
        )}
      </div>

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
        <div className="empty-plan">
          <p>
            No test plan yet. Colosseum will draft test cases that probe every policy you wrote,
            plus a few based on the inferred context. Nothing is attacked until you approve the
            plan.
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
            <p className="field-hint">Inferred context is required before a plan can be drafted.</p>
          )}
        </div>
      )}

      {phase === 'generating' && <GeneratingPanel />}

      {phase === 'ready' && plan && (
        <>
          {message && (
            <div className="notice notice-error" role="alert">
              <p>{message}</p>
            </div>
          )}

          <CoverageStrip plan={plan} target={target} />

          {approved && (
            <p className="notice notice-ok" role="status">
              Plan approved. Attacks will start from here once the attacker is available.
            </p>
          )}

          <div className="plan-toolbar">
            <p className="plan-count">
              {plan.testCases.length} test {plan.testCases.length === 1 ? 'case' : 'cases'}
            </p>
            {!approved && (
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
                  {approving ? 'Approving...' : 'Start attacks'}
                </button>
              </div>
            )}
          </div>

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

          {plan.testCases.length === 0 && (
            <p className="muted">
              This plan has no test cases. Add one below or regenerate the plan.
            </p>
          )}

          <ol className="case-list">
            {plan.testCases.map((testCase, index) => (
              <TestCaseCard
                key={testCase.id}
                testCase={testCase}
                index={index}
                policies={target.policies}
                strategies={strategies}
                locked={approved}
                onUpdate={(caseId, draft) => saveChange(api.updateCase(target.id, caseId, draft))}
                onDelete={(caseId) => saveChange(api.deleteCase(target.id, caseId))}
              />
            ))}
          </ol>

          {!approved &&
            (adding ? (
              <div className="case-card add-card">
                <h3 className="subhead">New test case</h3>
                <CaseForm
                  policies={target.policies}
                  strategies={strategies}
                  initial={null}
                  submitLabel="Add test case"
                  onSubmit={async (draft: TestCaseDraft) => {
                    const result = await saveChange(api.addCase(target.id, draft));
                    if (result.ok) {
                      setAdding(false);
                    }
                    return result;
                  }}
                  onCancel={() => setAdding(false)}
                />
              </div>
            ) : (
              <button type="button" className="btn btn-dashed" onClick={() => setAdding(true)}>
                Add a test case
              </button>
            ))}
        </>
      )}
    </section>
  );
}
