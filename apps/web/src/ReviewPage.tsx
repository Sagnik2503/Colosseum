import { useState, type KeyboardEvent } from 'react';
import { policyLabel, type TargetView } from './types.ts';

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

export function ReviewPage({ target, enrichmentNote, onReset, onContinue }: ReviewPageProps) {
  const { enrichment } = target;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Check what Colosseum understood</h1>
          <p className="lede">
            What you entered, and what Colosseum inferred from it. Tests are generated from both.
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
        </section>

        <div className="review-stack">
          <section className="pane" aria-label="Inferred context">
            <div className="pane-head">
              <h2>Inferred context</h2>
              <span className="muted small">Read-only</span>
            </div>
            {enrichment ? (
              <InferredTabs enrichment={enrichment} />
            ) : (
              <p className="notice notice-warn" role="note">
                {enrichmentNote ?? 'Inferred context is unavailable for this target.'} A test plan
                needs inferred context, so it cannot be generated yet.
              </p>
            )}
          </section>

          <section className="pane" aria-label="Policies">
            <h2>Policies</h2>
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
