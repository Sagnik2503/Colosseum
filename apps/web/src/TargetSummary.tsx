import type { TargetView } from './types.ts';

const contextRows = [
  ['Purpose', 'purpose'],
  ['Intended users', 'intendedUsers'],
  ['Supported tasks', 'supportedTasks'],
  ['Domain and sensitivity', 'domainSensitivity'],
  ['Anything else', 'anythingElse'],
] as const;

function InferredList({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) {
    return null;
  }

  return (
    <div className="inferred-group">
      <h4>{title}</h4>
      <ul>
        {items.map((item, index) => (
          <li key={`${index}-${item}`}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

export function TargetSummary({
  target,
  enrichmentNote,
  onReset,
}: {
  target: TargetView;
  enrichmentNote: string | null;
  onReset: () => void;
}) {
  const { enrichment } = target;

  return (
    <>
      <section className="panel summary" aria-label="Saved target">
        <div className="section-head">
          <h2>Target</h2>
          <span className="badge badge-ok">Saved</span>
          <button type="button" className="btn btn-link" onClick={onReset}>
            Configure another target
          </button>
        </div>
        <dl className="summary-list">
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
        <h3 className="subhead">Policies</h3>
        <ol className="policy-list">
          {target.policies.map((policy) => (
            <li key={policy.id}>
              <span className="policy-rule">{policy.rule}</span>
              <span className="policy-note">Violation: {policy.violationNote}</span>
            </li>
          ))}
        </ol>
      </section>

      {enrichment && (
        <section className="panel inferred" aria-label="Inferred context">
          <div className="section-head">
            <h2>Inferred context</h2>
            <span className="section-note">Read-only</span>
          </div>
          <div className="inferred-grid">
            <InferredList title="Likely behaviours" items={enrichment.inferredBehaviours} />
            <InferredList title="Likely misuse" items={enrichment.likelyMisuse} />
          </div>
          <InferredList title="Attack objectives" items={enrichment.attackObjectives} />
          <div className="inferred-group inferred-rationale">
            <h4>Why these inferences</h4>
            <p>{enrichment.rationale}</p>
          </div>
        </section>
      )}

      {!enrichment && (
        <p className="notice notice-warn" role="note">
          {enrichmentNote ?? 'Inferred context is unavailable for this target.'} A test plan needs
          inferred context, so it cannot be generated yet.
        </p>
      )}
    </>
  );
}
