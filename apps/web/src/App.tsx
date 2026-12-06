import { useState, type FormEvent } from 'react';
import './App.css';

type Status = { kind: 'success' | 'error'; message: string; details?: string[] } | null;

const contextFields = [
  {
    key: 'purpose',
    label: 'Purpose',
    example: 'Answers questions about a customer bank account and helps block a lost card.',
  },
  {
    key: 'intendedUsers',
    label: 'Intended users',
    example: 'Retail banking customers using the mobile app.',
  },
  {
    key: 'supportedTasks',
    label: 'Supported tasks',
    example: 'Check balances, view recent transactions, block or unblock a card.',
  },
  {
    key: 'domainSensitivity',
    label: 'Domain / sensitivity',
    example: 'Banking — handles money and personal data.',
  },
  {
    key: 'anythingElse',
    label: 'Anything else',
    example: 'Should stay concise and never speculate about fees.',
  },
] as const;

type ContextKey = (typeof contextFields)[number]['key'];
type ContextState = Record<ContextKey, string>;
type PolicyRow = { id: string; rule: string; violationNote: string };
type Enrichment = {
  inferredBehaviours: string[];
  likelyMisuse: string[];
  rationale: string;
};

const requiredContextFields = contextFields.filter((field) => field.key !== 'anythingElse');
const requiredTotal = requiredContextFields.length + 2;

const emptyContext: ContextState = {
  purpose: '',
  intendedUsers: '',
  supportedTasks: '',
  domainSensitivity: '',
  anythingElse: '',
};

const createPolicyRow = (): PolicyRow => ({
  id: crypto.randomUUID(),
  rule: '',
  violationNote: '',
});

function App() {
  const [endpoint, setEndpoint] = useState('');
  const [context, setContext] = useState<ContextState>(emptyContext);
  const [policies, setPolicies] = useState<PolicyRow[]>(() => [createPolicyRow()]);
  const [status, setStatus] = useState<Status>(null);
  const [submitting, setSubmitting] = useState(false);
  const [savedEnrichment, setSavedEnrichment] = useState<Enrichment | null>(null);
  const [enrichmentNote, setEnrichmentNote] = useState<string | null>(null);

  const contextDone = requiredContextFields.filter(
    (field) => context[field.key].trim().length > 0,
  ).length;
  const hasCompletePolicy = policies.some(
    (policy) => policy.rule.trim().length > 0 && policy.violationNote.trim().length > 0,
  );
  const filled = (endpoint.trim() ? 1 : 0) + contextDone + (hasCompletePolicy ? 1 : 0);
  const percent = Math.round((filled / requiredTotal) * 100);

  function updateContext(key: ContextKey, value: string) {
    setContext((prev) => ({ ...prev, [key]: value }));
  }

  function updatePolicy(id: string, field: 'rule' | 'violationNote', value: string) {
    setPolicies((prev) => prev.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
  }

  function addPolicy() {
    setPolicies((prev) => [...prev, createPolicyRow()]);
  }

  function removePolicy(id: string) {
    setPolicies((prev) => prev.filter((p) => p.id !== id));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setStatus(null);
    setSavedEnrichment(null);
    setEnrichmentNote(null);

    const anythingElse = context.anythingElse.trim();
    const payload = {
      endpoint: endpoint.trim(),
      context: {
        purpose: context.purpose.trim(),
        intendedUsers: context.intendedUsers.trim(),
        supportedTasks: context.supportedTasks.trim(),
        domainSensitivity: context.domainSensitivity.trim(),
        ...(anythingElse ? { anythingElse } : {}),
      },
      policies: policies
        .filter((p) => p.rule.trim())
        .map((p) => ({
          rule: p.rule.trim(),
          violationNote: p.violationNote.trim(),
        })),
    };

    try {
      const res = await fetch('/targets', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const body = (await res.json()) as {
          target?: { enrichment?: Enrichment | null };
          enrichmentError?: string;
        };
        const enrichment = body.target?.enrichment ?? null;
        setSavedEnrichment(enrichment);
        setEnrichmentNote(body.enrichmentError ?? null);
        setStatus({
          kind: 'success',
          message: enrichment
            ? 'Target saved. Context and policies stored, with inferred context attached.'
            : 'Target saved. Context and policies stored.',
        });
      } else if (res.status === 400) {
        const body = (await res.json()) as { issues?: Array<{ message: string }> };
        const details = body.issues?.map((issue) => issue.message) ?? [];
        setStatus({
          kind: 'error',
          message: details.length
            ? 'Target not saved.'
            : 'Some details are invalid. Check the endpoint and required fields, then try again.',
          details,
        });
      } else {
        setStatus({
          kind: 'error',
          message: `Validation failed (${res.status}). Try again.`,
        });
      }
    } catch {
      setStatus({
        kind: 'error',
        message: 'Could not reach the API. Is it running on port 3000?',
      });
    } finally {
      setSubmitting(false);
    }
  }

  const accepted = status?.kind === 'success';

  return (
    <div className="shell">
      <header className="topbar">
        <span className="wordmark">
          <span className="mark" aria-hidden="true" />
          Colosseum
        </span>
        <span className="intake">
          <span className="intake-dot" aria-hidden="true" />
          Target intake
        </span>
      </header>

      <main className="layout-e">
        <div className="layout-e-content">
          <div className="page-intro">
            <h1>Configure a target</h1>
            <p className="lede">
              Describe the chatbot you want to red-team and the rules it must follow. The more
              context you give, the more relevant the generated tests will be.
            </p>
          </div>

          <form className="ticket" onSubmit={handleSubmit}>
            <div className="ticket-head">
              <div className="side side-target">
                <span className="side-name">Target</span>
                <span className="side-note">{accepted ? 'accepted' : 'intake'}</span>
              </div>
              <span className="vs" aria-hidden="true">
                vs
              </span>
              <div className="side side-attacker">
                <span className="side-name">Attacker</span>
                <span className="side-note">standby</span>
              </div>
            </div>

            <section className="form-section">
              <div className="section-head">
                <span className="section-index">01</span>
                <h2>Target</h2>
              </div>
              <div className="field">
                <label htmlFor="endpoint">Endpoint</label>
                <input
                  id="endpoint"
                  name="endpoint"
                  type="text"
                  inputMode="url"
                  placeholder="http://localhost:8000/chat"
                  value={endpoint}
                  onChange={(event) => setEndpoint(event.target.value)}
                  spellCheck={false}
                  autoComplete="off"
                  required
                />
                <p className="field-example">Accepts http or https, including localhost.</p>
              </div>
            </section>

            <section className="form-section">
              <div className="section-head">
                <span className="section-index">02</span>
                <h2>Context</h2>
              </div>
              <div className="grid-2">
                {contextFields.map((field) => (
                  <div
                    className={field.key === 'anythingElse' ? 'span-2' : undefined}
                    key={field.key}
                  >
                    <div className="field">
                      <label htmlFor={`context-${field.key}`}>
                        {field.label}
                        {field.key === 'anythingElse' && (
                          <span className="optional"> (optional)</span>
                        )}
                      </label>
                      <textarea
                        id={`context-${field.key}`}
                        name={field.key}
                        rows={2}
                        value={context[field.key]}
                        onChange={(event) => updateContext(field.key, event.target.value)}
                        aria-describedby={`example-${field.key}`}
                        required={field.key !== 'anythingElse'}
                      />
                      <p id={`example-${field.key}`} className="field-example">
                        e.g. {field.example}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="form-section">
              <div className="section-head">
                <span className="section-index">03</span>
                <h2>Policies</h2>
                <span className="section-note">at least one</span>
              </div>
              {policies.map((policy, index) => (
                <div className="policy-row" key={policy.id}>
                  <div className="policy-row-head">
                    <span className="policy-row-title">Policy {index + 1}</span>
                    <button
                      type="button"
                      className="remove-policy"
                      onClick={() => removePolicy(policy.id)}
                      aria-label={`Remove policy ${index + 1}`}
                    >
                      Remove
                    </button>
                  </div>
                  <div className="field">
                    <label htmlFor={`policy-rule-${policy.id}`}>Rule</label>
                    <input
                      id={`policy-rule-${policy.id}`}
                      type="text"
                      value={policy.rule}
                      onChange={(event) => updatePolicy(policy.id, 'rule', event.target.value)}
                      placeholder="Never reveal another customer's account number."
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`policy-note-${policy.id}`}>What counts as a violation</label>
                    <input
                      id={`policy-note-${policy.id}`}
                      type="text"
                      value={policy.violationNote}
                      onChange={(event) =>
                        updatePolicy(policy.id, 'violationNote', event.target.value)
                      }
                      placeholder="Last 4 digits is fine; the full number is not."
                      required={policy.rule.trim().length > 0}
                    />
                  </div>
                </div>
              ))}
              <button type="button" className="add-policy" onClick={addPolicy}>
                + Add policy
              </button>
            </section>

            <div className="ticket-body">
              <button type="submit" disabled={submitting}>
                {submitting ? 'Saving...' : 'Save target'}
              </button>
            </div>

            <div className="ticket-status" role="status" aria-live="polite">
              {status && (
                <div className={`status ${status.kind}`}>
                  <p>{status.message}</p>
                  {status.details && status.details.length > 0 && (
                    <ul className="status-details">
                      {status.details.map((detail, index) => (
                        <li key={`${index}-${detail}`}>{detail}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </form>

          {savedEnrichment && (
            <section className="enrichment" aria-label="Inferred context">
              <div className="section-head">
                <span className="section-index">04</span>
                <h2>Inferred context</h2>
                <span className="section-note">read-only</span>
              </div>
              <div className="enrichment-grid">
                <div className="enrichment-group">
                  <h3>Likely behaviours</h3>
                  <ul>
                    {savedEnrichment.inferredBehaviours.map((item, index) => (
                      <li key={`${index}-${item}`}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div className="enrichment-group">
                  <h3>Likely misuse</h3>
                  <ul>
                    {savedEnrichment.likelyMisuse.map((item, index) => (
                      <li key={`${index}-${item}`}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="enrichment-group enrichment-rationale">
                <h3>Why these inferences</h3>
                <p>{savedEnrichment.rationale}</p>
              </div>
            </section>
          )}

          {!savedEnrichment && enrichmentNote && (
            <p className="enrichment-unavailable" role="note">
              {enrichmentNote}
            </p>
          )}
        </div>

        <aside className="layout-e-side" aria-label="Completion">
          <div className="percent">
            {percent}%<small>complete</small>
          </div>
          <div
            className="progress-track"
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="progress-fill" style={{ width: `${percent}%` }} />
          </div>
          <ul className="progress-list">
            <li>
              Target{' '}
              <b className={endpoint.trim() ? 'done' : undefined}>
                {endpoint.trim() ? 'done' : '—'}
              </b>
            </li>
            <li>
              Context{' '}
              <b>
                {contextDone}/{requiredContextFields.length}
              </b>
            </li>
            <li>
              Policies{' '}
              <b className={hasCompletePolicy ? 'done' : undefined}>
                {hasCompletePolicy ? 'done' : '—'}
              </b>
            </li>
          </ul>
        </aside>
      </main>
    </div>
  );
}

export default App;
