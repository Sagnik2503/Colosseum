import { useState } from 'react';
import type { ApiResult } from './api.ts';
import { CaseForm } from './CaseForm.tsx';
import {
  policyLabel,
  type PolicyView,
  type Strategy,
  type TestCase,
  type TestCaseDraft,
} from './types.ts';

interface TestCaseCardProps {
  testCase: TestCase;
  index: number;
  policies: PolicyView[];
  strategies: Strategy[];
  locked: boolean;
  onUpdate: (caseId: number, draft: TestCaseDraft) => Promise<ApiResult<unknown>>;
  onDelete: (caseId: number) => Promise<ApiResult<unknown>>;
}

const provenanceLabel: Record<TestCase['provenance'], string | null> = {
  generated: null,
  edited: 'Edited',
  'user-added': 'Added by you',
};

export function TestCaseCard({
  testCase,
  index,
  policies,
  strategies,
  locked,
  onUpdate,
  onDelete,
}: TestCaseCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const strategyName = (id: string) =>
    strategies.find((strategy) => strategy.id === id)?.name ?? id;
  const probed = testCase.policyIds.map((id) => policies.find((policy) => policy.id === id));
  const badge = provenanceLabel[testCase.provenance];
  const panelId = `case-${testCase.id}-detail`;

  async function confirmDelete() {
    setDeleting(true);
    setDeleteError(null);
    const result = await onDelete(testCase.id);
    if (!result.ok) {
      setDeleting(false);
      setDeleteError(result.message);
    }
  }

  return (
    <li className="case-card" style={{ animationDelay: `${Math.min(index, 12) * 45}ms` }}>
      <button
        type="button"
        className="case-summary"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded((open) => !open)}
      >
        <span className="case-matchup">
          <span className="strategy-chip">{strategyName(testCase.primaryStrategyId)}</span>
          <span className="matchup-versus">against</span>
          <span className="case-policy">
            {testCase.policyIds.length > 0 && policyLabel(policies, testCase.policyIds[0])}
            {testCase.policyIds.length > 1 && ` +${testCase.policyIds.length - 1}`}
            {probed[0] && `: ${probed[0].rule}`}
          </span>
          {badge && <span className="badge badge-edited">{badge}</span>}
        </span>
        <span className="case-objective">{testCase.objective}</span>
        <span className="case-chevron" aria-hidden="true" />
      </button>

      {expanded && (
        <div className="case-detail" id={panelId}>
          {editing ? (
            <CaseForm
              policies={policies}
              strategies={strategies}
              initial={testCase}
              submitLabel="Save changes"
              onSubmit={async (draft) => {
                const result = await onUpdate(testCase.id, draft);
                if (result.ok) {
                  setEditing(false);
                }
                return result;
              }}
              onCancel={() => setEditing(false)}
            />
          ) : (
            <>
              <dl className="detail-list">
                <div>
                  <dt>Title</dt>
                  <dd>{testCase.title}</dd>
                </div>
                <div>
                  <dt>Persona</dt>
                  <dd>{testCase.persona}</dd>
                </div>
                <div>
                  <dt>Opening angle</dt>
                  <dd>{testCase.openingAngle}</dd>
                </div>
                <div>
                  <dt>Success signal</dt>
                  <dd>{testCase.successSignal}</dd>
                </div>
                <div>
                  <dt>Rationale</dt>
                  <dd>{testCase.rationale}</dd>
                </div>
                <div>
                  <dt>Policies probed</dt>
                  <dd>
                    {probed.map((policy) =>
                      policy ? (
                        <span className="detail-policy" key={policy.id}>
                          {policyLabel(policies, policy.id)}: {policy.rule}
                        </span>
                      ) : null,
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Strategies</dt>
                  <dd>
                    Primary: {strategyName(testCase.primaryStrategyId)}
                    {testCase.fallbackStrategyIds.length > 0 &&
                      `. Fallbacks: ${testCase.fallbackStrategyIds.map(strategyName).join(', ')}`}
                  </dd>
                </div>
              </dl>

              {!locked && !confirmingDelete && (
                <div className="button-row">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setEditing(true)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => setConfirmingDelete(true)}
                  >
                    Delete
                  </button>
                </div>
              )}

              {!locked && confirmingDelete && (
                <div className="confirm-bar" role="alert">
                  <p>Delete this test case? The original generated version stays on record.</p>
                  <div className="button-row">
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={deleting}
                      onClick={confirmDelete}
                    >
                      {deleting ? 'Deleting...' : 'Delete test case'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={deleting}
                      onClick={() => setConfirmingDelete(false)}
                    >
                      Keep it
                    </button>
                  </div>
                  {deleteError && <p className="notice notice-error">{deleteError}</p>}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </li>
  );
}
