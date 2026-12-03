import { useState, type FormEvent } from 'react';
import './App.css';

type Status = { kind: 'success' | 'error'; message: string } | null;

function App() {
  const [endpoint, setEndpoint] = useState('');
  const [status, setStatus] = useState<Status>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = endpoint.trim();
    setSubmitting(true);
    setStatus(null);

    try {
      const res = await fetch('/targets', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ endpoint: value }),
      });

      if (res.ok) {
        setStatus({
          kind: 'success',
          message: 'Target accepted. Ready for the first match.',
        });
      } else if (res.status === 400) {
        setStatus({
          kind: 'error',
          message: "That doesn't look like a valid http(s) URL. Check the address and try again.",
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

      <main className="stage">
        <section className="intro">
          <h1>Connect a target</h1>
          <p className="lede">
            Paste the endpoint of the chatbot you want to red-team. We check the URL before the
            first match begins.
          </p>
        </section>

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

          <div className="ticket-body">
            <label htmlFor="endpoint">Target endpoint</label>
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
              aria-invalid={status?.kind === 'error'}
              aria-describedby="endpoint-hint"
            />
            <button type="submit" disabled={submitting}>
              {submitting ? 'Validating...' : 'Validate target'}
            </button>
            <p id="endpoint-hint" className="hint">
              Accepts http or https, including localhost.
            </p>
          </div>

          <div className="ticket-status" role="status" aria-live="polite">
            {status && <p className={`status ${status.kind}`}>{status.message}</p>}
          </div>
        </form>
      </main>
    </div>
  );
}

export default App;
