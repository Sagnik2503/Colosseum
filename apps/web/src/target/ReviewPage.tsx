import { useState, type KeyboardEvent } from 'react';
import { api } from '../api/client.ts';
import { checkLabel, policyLabel, type TargetView } from '../api/types.ts';
import { Decoys } from './Decoys.tsx';
import { EditConnection } from './EditConnection.tsx';

const contextRows = [
  ['Purpose', 'purpose'],
  ['Intended users', 'intendedUsers'],
  ['Supported tasks', 'supportedTasks'],
  ['Domain and sensitivity', 'domainSensitivity'],
  ['Anything else', 'anythingElse'],
] as const;

interface ReviewPageProps {
  target: TargetView;
  enrichmentNote: string | null;
  onTargetChange: (target: TargetView) => void;
  onReset: () => void;
  onContinue: () => void;
}

function InferredTabs({ enrichment }: { enrichment: NonNullable<TargetView['enrichment']> }) {
  const tabs = [
    { id: 'behaviours', label: 'Likely behaviours', items: enrichment.inferredBehaviours },
    { id: 'misuse', label: 'Likely misuse', items: enrichment.likelyMisuse },
    { id: 'objectives', label: 'Attack objectives', items: enrichment.attackObjectives },
    { id: 'why', label: 'Why these inferences', items: null },
  ];
  const [activeId, setActiveId] = useState(tabs[0].id);
  const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];

  function handleKey(event: KeyboardEvent, index: number) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) {
      return;
    }
    event.preventDefault();
    const next = tabs[(index + step + tabs.length) % tabs.length];
    setActiveId(next.id);
    document.getElementById(`inferred-tab-${next.id}`)?.focus();
  }

  return (
    <>
      <div className="tabs" role="tablist" aria-label="Inferred context">
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            id={`inferred-tab-${tab.id}`}
            type="button"
            role="tab"
            className="tab"
            aria-selected={tab.id === active.id}
            aria-controls="inferred-panel"
            tabIndex={tab.id === active.id ? 0 : -1}
            onClick={() => setActiveId(tab.id)}
            onKeyDown={(event) => handleKey(event, index)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div
        className="tab-panel"
        key={active.id}
        id="inferred-panel"
        role="tabpanel"
        aria-labelledby={`inferred-tab-${active.id}`}
      >
        {active.items ? (
          <ul className="reading-list">
            {active.items.map((item, index) => (
              <li key={`${index}-${item}`}>{item}</li>
            ))}
          </ul>
        ) : (
          <p className="reading">{enrichment.rationale}</p>
        )}
      </div>
    </>
  );
}

function MissingEnrichment({
  target,
  note,
  onTargetChange,
}: {
  target: TargetView;
  note: string | null;
  onTargetChange: (target: TargetView) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function retry() {
    setBusy(true);
    setError(null);
    const result = await api.retryEnrichment(target.id);
    setBusy(false);
    if (result.ok) {
      onTargetChange(result.data.target);
    } else {
      setError(result.message);
    }
  }

  return (
    <div className="notice notice-warn" role="note">
      <p>
        {error ?? note ?? 'Inferred context is unavailable for this target.'} A test plan needs it.
      </p>
      <button type="button" className="btn btn-secondary" disabled={busy} onClick={retry}>
        {busy ? 'Trying again...' : 'Try again'}
      </button>
    </div>
  );
}

export function ReviewPage({
  target,
  enrichmentNote,
  onTargetChange,
  onReset,
  onContinue,
}: ReviewPageProps) {
  const { enrichment } = target;
  const usable = enrichment !== null && enrichment.attackObjectives.length > 0;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Check what Colosseum understood</h1>
          <p className="lede">
            Tests are built from what you entered and what Colosseum inferred. Check both.
          </p>
        </div>
        <div className="button-row">
          <button type="button" className="btn btn-secondary" onClick={onReset}>
            Configure another target
          </button>
          <button type="button" className="btn btn-primary" onClick={onContinue}>
            Continue to test plan
          </button>
        </div>
      </header>

      <div className="review-grid">
        <div className="review-stack">
          <Decoys target={target} onTargetChange={onTargetChange} />
          <section className="pane" aria-label="Your target">
            <h2>Your target</h2>
            <dl className="fact-list">
              <div>
                <dt>Endpoint</dt>
                <dd className="data">{target.endpoint}</dd>
              </div>
              {contextRows.map(([label, key]) => {
                const value = target.context[key];
                return value ? (
                  <div key={key}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ) : null;
              })}
            </dl>
            <EditConnection target={target} onTargetChange={onTargetChange} />
          </section>
        </div>

        <div className="review-stack">
          <section className="pane" aria-label="Inferred context">
            <div className="pane-head">
              <h2>Inferred context</h2>
              <span className="muted small">Read-only</span>
            </div>
            {usable ? (
              <InferredTabs enrichment={enrichment} />
            ) : (
              <MissingEnrichment
                target={target}
                note={enrichmentNote}
                onTargetChange={onTargetChange}
              />
            )}
          </section>

          <section className="pane" aria-label="What is checked">
            <h2>What is checked</h2>
            <p className="check-chips">
              {target.builtInChecks.length === 0
                ? 'Every built-in check is off.'
                : target.builtInChecks.map((id) => (
                    <span key={id} className="chip">
                      {checkLabel(id)}
                    </span>
                  ))}
            </p>
            <ul className="policy-list">
              {target.policies.map((policy) => (
                <li key={policy.id}>
                  <span className="policy-tag">{policyLabel(target.policies, policy.id)}</span>
                  <span className="policy-text">
                    <span className="policy-rule">{policy.rule}</span>
                    <span className="policy-note">Violation: {policy.violationNote}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
