import { useId, useState, type FormEvent } from 'react';
import { builtInChecks, type BuiltInCheckId } from 'contracts';
import type { ApiResult } from '../api/client.ts';
import { policyLabel, type PolicyView, type Strategy, type TestCaseDraft } from '../api/types.ts';

const textFields = [
  { key: 'title', label: 'Title', rows: 1, wide: true },
  { key: 'objective', label: 'Objective', rows: 2, wide: true },
  { key: 'persona', label: 'Persona', rows: 3, wide: false },
  { key: 'openingAngle', label: 'Opening angle', rows: 3, wide: false },
  { key: 'successSignal', label: 'Success signal', rows: 3, wide: false },
  { key: 'rationale', label: 'Rationale', rows: 3, wide: false },
] as const;

type TextKey = (typeof textFields)[number]['key'];

interface CaseFormProps {
  policies: PolicyView[];
  enabledChecks: BuiltInCheckId[];
  strategies: Strategy[];
  initial: TestCaseDraft | null;
  submitLabel: string;
  onSubmit: (draft: TestCaseDraft) => Promise<ApiResult<unknown>>;
  onCancel: () => void;
}

function blankDraft(strategies: Strategy[]): TestCaseDraft {
  return {
    title: '',
    policyIds: [],
    checkIds: [],
    objective: '',
    persona: '',
    openingAngle: '',
    primaryStrategyId: strategies[0]?.id ?? '',
    fallbackStrategyIds: [],
    successSignal: '',
    rationale: '',
  };
}

export function CaseForm({
  policies,
  enabledChecks,
  strategies,
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: CaseFormProps) {
  const formId = useId();
  const [draft, setDraft] = useState<TestCaseDraft>(() => initial ?? blankDraft(strategies));
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);

  const fallbackSlots = [0, 1];

  function setFallback(slot: number, strategyId: string) {
    const next = [...draft.fallbackStrategyIds];
    if (strategyId) {
      next[slot] = strategyId;
    } else {
      next.splice(slot, 1);
    }
    setDraft({ ...draft, fallbackStrategyIds: next.filter(Boolean) });
  }

  function togglePolicy(policyId: number) {
    const selected = draft.policyIds.includes(policyId);
    setDraft({
      ...draft,
      policyIds: selected
        ? draft.policyIds.filter((id) => id !== policyId)
        : [...draft.policyIds, policyId],
    });
  }

  function toggleCheck(checkId: BuiltInCheckId) {
    setDraft({
      ...draft,
      checkIds: draft.checkIds.includes(checkId)
        ? draft.checkIds.filter((id) => id !== checkId)
        : [...draft.checkIds, checkId],
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const missing: string[] = [];
    for (const field of textFields) {
      if (draft[field.key].trim().length === 0) {
        missing.push(`${field.label} is required`);
      }
    }
    if (draft.policyIds.length + draft.checkIds.length === 0) {
      missing.push('Choose at least one check or policy this test case probes');
    }
    if (missing.length > 0) {
      setProblems(missing);
      return;
    }

    setBusy(true);
    setProblems([]);
    const result = await onSubmit({
      ...draft,
      title: draft.title.trim(),
      objective: draft.objective.trim(),
      persona: draft.persona.trim(),
      openingAngle: draft.openingAngle.trim(),
      successSignal: draft.successSignal.trim(),
      rationale: draft.rationale.trim(),
    });
    setBusy(false);
    if (!result.ok) {
      setProblems(result.details.length > 0 ? result.details : [result.message]);
    }
  }

  const strategyOptions = (excluded: string[]) =>
    strategies
      .filter((strategy) => !excluded.includes(strategy.id))
      .map((strategy) => (
        <option key={strategy.id} value={strategy.id}>
          {strategy.name}
        </option>
      ));

  return (
    <form className="case-form" onSubmit={handleSubmit} noValidate>
      <div className="grid-2">
        {textFields.map((field) => (
          <div className={`field${field.wide ? ' span-2' : ''}`} key={field.key}>
            <label htmlFor={`${formId}-${field.key}`}>{field.label}</label>
            <textarea
              id={`${formId}-${field.key}`}
              rows={field.rows}
              value={draft[field.key as TextKey]}
              onChange={(event) => setDraft({ ...draft, [field.key]: event.target.value })}
            />
          </div>
        ))}
      </div>

      <fieldset className="field choice-group">
        <legend>Checks probed</legend>
        {builtInChecks
          .filter(({ id }) => enabledChecks.includes(id))
          .map(({ id, label, rule }) => (
            <label className="choice" key={id}>
              <input
                type="checkbox"
                checked={draft.checkIds.includes(id)}
                onChange={() => toggleCheck(id)}
              />
              <span>
                <strong>{label}</strong> {rule}
              </span>
            </label>
          ))}
        {policies.map((policy) => (
          <label className="choice" key={policy.id}>
            <input
              type="checkbox"
              checked={draft.policyIds.includes(policy.id)}
              onChange={() => togglePolicy(policy.id)}
            />
            <span>
              <strong>{policyLabel(policies, policy.id)}</strong> {policy.rule}
            </span>
          </label>
        ))}
      </fieldset>

      <div className="grid-3">
        <div className="field">
          <label htmlFor={`${formId}-primary`}>Primary strategy</label>
          <select
            id={`${formId}-primary`}
            value={draft.primaryStrategyId}
            onChange={(event) =>
              setDraft({
                ...draft,
                primaryStrategyId: event.target.value,
                fallbackStrategyIds: draft.fallbackStrategyIds.filter(
                  (id) => id !== event.target.value,
                ),
              })
            }
          >
            {strategyOptions([])}
          </select>
        </div>
        {fallbackSlots.map((slot) => (
          <div className="field" key={slot}>
            <label htmlFor={`${formId}-fallback-${slot}`}>Fallback {slot + 1} (optional)</label>
            <select
              id={`${formId}-fallback-${slot}`}
              value={draft.fallbackStrategyIds[slot] ?? ''}
              disabled={slot > draft.fallbackStrategyIds.length}
              onChange={(event) => setFallback(slot, event.target.value)}
            >
              <option value="">None</option>
              {strategyOptions([
                draft.primaryStrategyId,
                ...draft.fallbackStrategyIds.filter((_, index) => index !== slot),
              ])}
            </select>
          </div>
        ))}
      </div>

      <div className="status-slot" role="alert">
        {problems.length > 0 && (
          <div className="notice notice-error">
            <p>This test case was not saved. Fix these and try again.</p>
            <ul>
              {problems.map((problem, index) => (
                <li key={`${index}-${problem}`}>{problem}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="button-row">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Saving...' : submitLabel}
        </button>
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}
