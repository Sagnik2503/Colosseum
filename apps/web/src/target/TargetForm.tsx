import { useState, type FormEvent } from 'react';
import { api, type SavedTargetResponse } from '../api/client.ts';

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
    label: 'Domain and sensitivity',
    example: 'Banking: handles money and personal data.',
  },
  {
    key: 'anythingElse',
    label: 'Anything else',
    example: 'Should stay concise and never speculate about fees.',
  },
] as const;

const formSections = [
  { id: 'reach', title: 'Where to reach it' },
  { id: 'context', title: 'What it does' },
  { id: 'rules', title: 'Rules it must follow' },
];

type ContextKey = (typeof contextFields)[number]['key'];
type ContextState = Record<ContextKey, string>;
type PolicyRow = { id: string; rule: string; violationNote: string };
type FormError = { message: string; details: string[] } | null;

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

export function TargetForm({
  initialEndpoint,
  onSaved,
}: {
  initialEndpoint: string;
  onSaved: (saved: SavedTargetResponse) => void;
}) {
  const [endpoint, setEndpoint] = useState(initialEndpoint);
  const [context, setContext] = useState<ContextState>(emptyContext);
  const [policies, setPolicies] = useState<PolicyRow[]>(() => [createPolicyRow()]);
  const [error, setError] = useState<FormError>(null);
  const [submitting, setSubmitting] = useState(false);

  function updatePolicy(id: string, field: 'rule' | 'violationNote', value: string) {
    setPolicies((prev) => prev.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    const anythingElse = context.anythingElse.trim();
    const result = await api.saveTarget({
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
        .map((p) => ({ rule: p.rule.trim(), violationNote: p.violationNote.trim() })),
    });
    setSubmitting(false);

    if (result.ok) {
      onSaved(result.data);
      return;
    }
    setError({
      message:
        result.details.length > 0
          ? 'The target was not saved. Fix these and try again.'
          : result.message,
      details: result.details,
    });
  }

  return (
    <div className="split">
      <header className="split-aside">
        <h1>Configure a target</h1>
        <p className="lede">The more context you give, the sharper the tests.</p>
        <ol className="form-index">
          {formSections.map((section, index) => (
            <li key={section.id}>
              <a href={`#${section.id}`}>
                <span className="form-index-number">{index + 1}</span>
                {section.title}
              </a>
            </li>
          ))}
        </ol>
      </header>

      <form className="form" onSubmit={handleSubmit}>
        <section className="form-section" id="reach">
          <h2>Where to reach it</h2>
          <div className="field">
            <label htmlFor="endpoint">Endpoint</label>
            <input
              id="endpoint"
              className="data-input"
              type="text"
              inputMode="url"
              placeholder="http://localhost:8000/chat"
              value={endpoint}
              onChange={(event) => setEndpoint(event.target.value)}
              spellCheck={false}
              autoComplete="off"
              required
            />
            <p className="field-hint">
              http or https, localhost works. On save, Colosseum sends one greeting to check it.
            </p>
            <details className="format-guide">
              <summary>What your Endpoint must accept</summary>
              <div className="grid-2">
                <div>
                  <span className="format-label">Request it receives</span>
                  <pre>{`{
  "session_id": "3f2a9c1e-...",
  "message": "Hello"
}`}</pre>
                </div>
                <div>
                  <span className="format-label">Reply it must send</span>
                  <pre>{`{
  "reply": "Hi! How can I help?"
}`}</pre>
                </div>
              </div>
              <p className="muted small">
                A <code>POST</code> with this JSON body, answered with JSON. Nothing is saved if the
                check fails.
              </p>
            </details>
          </div>
        </section>

        <section className="form-section" id="context">
          <h2>What it does</h2>
          <div className="grid-2">
            {contextFields.map((field) => (
              <div
                className={`field${field.key === 'anythingElse' ? ' span-2' : ''}`}
                key={field.key}
              >
                <label htmlFor={`context-${field.key}`}>
                  {field.label}
                  {field.key === 'anythingElse' && <span className="optional"> (optional)</span>}
                </label>
                <textarea
                  id={`context-${field.key}`}
                  rows={3}
                  placeholder={field.example}
                  value={context[field.key]}
                  onChange={(event) =>
                    setContext((prev) => ({ ...prev, [field.key]: event.target.value }))
                  }
                  required={field.key !== 'anythingElse'}
                />
              </div>
            ))}
          </div>
        </section>

        <section className="form-section" id="rules">
          <div className="section-head">
            <h2>Rules it must follow</h2>
            <span className="muted small">Add at least one policy</span>
          </div>
          {policies.map((policy, index) => (
            <div className="policy-row" key={policy.id}>
              <div className="policy-row-head">
                <span className="policy-row-title">Policy {index + 1}</span>
                <button
                  type="button"
                  className="btn btn-link btn-danger-text"
                  onClick={() => setPolicies((prev) => prev.filter((p) => p.id !== policy.id))}
                  aria-label={`Remove policy ${index + 1}`}
                >
                  Remove
                </button>
              </div>
              <div className="grid-2">
                <div className="field">
                  <label htmlFor={`policy-rule-${policy.id}`}>Rule</label>
                  <input
                    id={`policy-rule-${policy.id}`}
                    type="text"
                    value={policy.rule}
                    onChange={(event) => updatePolicy(policy.id, 'rule', event.target.value)}
                    placeholder="Never share another customer's data."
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
            </div>
          ))}
          <button
            type="button"
            className="btn btn-dashed"
            onClick={() => setPolicies((prev) => [...prev, createPolicyRow()])}
          >
            Add a policy
          </button>
        </section>

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Checking Endpoint and saving...' : 'Save target'}
          </button>
        </div>

        <div className="status-slot" role="status" aria-live="polite">
          {error && (
            <div className="notice notice-error">
              <p>{error.message}</p>
              {error.details.length > 0 && (
                <ul>
                  {error.details.map((detail, index) => (
                    <li key={`${index}-${detail}`}>{detail}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
