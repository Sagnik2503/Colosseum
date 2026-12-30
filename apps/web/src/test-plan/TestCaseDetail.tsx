import { useState } from 'react';
import { builtInChecks, type BuiltInCheckId } from 'contracts';
import type { ApiResult } from '../api/client.ts';
import { CaseForm } from './CaseForm.tsx';
import {
  policyLabel,
  type PolicyView,
  type Strategy,
  type TestCase,
  type TestCaseDraft,
} from '../api/types.ts';

interface TestCaseDetailProps {
  testCase: TestCase;
  policies: PolicyView[];
  enabledChecks: BuiltInCheckId[];
  strategies: Strategy[];
  locked: boolean;
  onUpdate: (caseId: number, draft: TestCaseDraft) => Promise<ApiResult<unknown>>;
  onDelete: (caseId: number) => Promise<ApiResult<unknown>>;
  onEnterArena: (caseId: number) => Promise<ApiResult<unknown>>;
}

export function TestCaseDetail({
  testCase,
  policies,
  enabledChecks,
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
  const approach = [testCase.primaryStrategyId, ...testCase.fallbackStrategyIds].map(strategyName);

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
          enabledChecks={enabledChecks}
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
            <p className="provenance">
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
        {locked && (
          <div className="enter-arena">
            <button
              type="button"
              className="btn btn-primary btn-large"
              disabled={entering}
              onClick={enterArena}
            >
              {entering ? 'Starting the Match...' : 'Enter the arena'}
            </button>
            <p className="field-hint">
              Up to 20 Attacker messages. Uses paid AI calls, usually $0.02 to $0.10.
            </p>
          </div>
        )}
      </header>

      {locked && enterError && (
        <p className="notice notice-error" role="alert">
          {enterError}
        </p>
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

      <p className="objective">{testCase.objective}</p>

      <div className="case-facts">
        <div className="case-fact">
          <h3>Checks probed</h3>
          <ul className="plain-list">
            {builtInChecks
              .filter(({ id }) => testCase.checkIds.includes(id))
              .map(({ id, label, rule }) => (
                <li key={id}>
                  <span className="policy-tag">{label}</span> {rule}
                </li>
              ))}
            {probed.map((policy) => (
              <li key={policy.id}>
                <span className="policy-tag">{policyLabel(policies, policy.id)}</span> {policy.rule}
              </li>
            ))}
          </ul>
        </div>
        <div className="case-fact">
          <h3>Attack route</h3>
          <ol className="route" aria-label="Attack Strategies in order">
            {approach.map((name, index) => (
              <li key={`${index}-${name}`} className={index === 0 ? 'route-primary' : undefined}>
                {name}
              </li>
            ))}
          </ol>
        </div>
      </div>

      <dl className="playbook">
        <div>
          <dt>Persona</dt>
          <dd>{testCase.persona}</dd>
        </div>
        <div>
          <dt>Opening angle</dt>
          <dd>{testCase.openingAngle}</dd>
        </div>
        <div className="playbook-signal">
          <dt>Success signal</dt>
          <dd>{testCase.successSignal}</dd>
        </div>
      </dl>

      <details className="disclosure">
        <summary>Why this test</summary>
        <p>{testCase.rationale}</p>
      </details>
    </article>
  );
}
