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

interface TestCaseDetailProps {
  testCase: TestCase;
  policies: PolicyView[];
  strategies: Strategy[];
  locked: boolean;
  onUpdate: (caseId: number, draft: TestCaseDraft) => Promise<ApiResult<unknown>>;
  onDelete: (caseId: number) => Promise<ApiResult<unknown>>;
  onEnterArena: (caseId: number) => Promise<ApiResult<unknown>>;
}

export function TestCaseDetail({
  testCase,
  policies,
  strategies,
  locked,
  onUpdate,
  onDelete,
  onEnterArena,
}: TestCaseDetailProps) {
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [entering, setEntering] = useState(false);
  const [enterError, setEnterError] = useState<string | null>(null);

  const strategyName = (id: string) =>
    strategies.find((strategy) => strategy.id === id)?.name ?? id;
  const probed = testCase.policyIds.flatMap(
    (id) => policies.find((policy) => policy.id === id) ?? [],
  );
  const approach = [testCase.primaryStrategyId, ...testCase.fallbackStrategyIds]
    .map(strategyName)
    .join(', then ');

  async function confirmDelete() {
    setDeleting(true);
    setDeleteError(null);
    const result = await onDelete(testCase.id);
    if (!result.ok) {
      setDeleting(false);
      setDeleteError(result.message);
    }
  }

  async function enterArena() {
    setEntering(true);
    setEnterError(null);
    const result = await onEnterArena(testCase.id);
    if (!result.ok) {
      setEntering(false);
      setEnterError(result.message);
    }
  }

  if (editing) {
    return (
      <article className="pane">
        <h2>Edit test case</h2>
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
      </article>
    );
  }

  return (
    <article className="pane case-detail" aria-label={testCase.title}>
      <header className="case-detail-head">
        <div>
          <h2>{testCase.title}</h2>
          {testCase.provenance !== 'generated' && (
            <p className="muted small">
              {testCase.provenance === 'edited' ? 'Edited by you' : 'Added by you'}
            </p>
          )}
        </div>
        {!locked && !confirmingDelete && (
          <div className="button-row">
            <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>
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
      </header>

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

      {locked && (
        <div className="enter-arena">
          <button
            type="button"
            className="btn btn-primary"
            disabled={entering}
            onClick={enterArena}
          >
            {entering ? 'Starting the Match...' : 'Enter the arena'}
          </button>
          <p className="muted small">
            The Match makes up to 20 Attacker messages to your chatbot, and each one costs model
            calls.
          </p>
          {enterError && (
            <p className="notice notice-error" role="alert">
              {enterError}
            </p>
          )}
        </div>
      )}

      <p className="objective">{testCase.objective}</p>

      <dl className="fact-rows">
        <div>
          <dt>Policies probed</dt>
          <dd>
            <ul className="plain-list">
              {probed.map((policy) => (
                <li key={policy.id}>
                  <span className="policy-tag">{policyLabel(policies, policy.id)}</span>{' '}
                  {policy.rule}
                </li>
              ))}
            </ul>
          </dd>
        </div>
        <div>
          <dt>Attack approach</dt>
          <dd>{approach}</dd>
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
        <div className="is-secondary">
          <dt>Why this test</dt>
          <dd>{testCase.rationale}</dd>
        </div>
      </dl>
    </article>
  );
}
