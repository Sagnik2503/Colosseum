import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { attackLimits, spendingCapUsd } from 'contracts';
import { api } from '../api/client.ts';
import type { LatestRun } from '../api/types.ts';
import { formatUsd } from '../results/money.ts';

export function RunPlan({ targetId }: { targetId: number }) {
  const navigate = useNavigate();
  const [latest, setLatest] = useState<LatestRun | null>(null);
  const [cap, setCap] = useState(String(spendingCapUsd.default));
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.latestRun(targetId).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setLatest(result.data);
      } else {
        setError(result.message);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [targetId]);

  async function start(event: FormEvent) {
    event.preventDefault();
    setStarting(true);
    setError(null);
    const result = await api.startRun(targetId, Number(cap));
    if (result.ok) {
      navigate(`/target/${targetId}/attacks`);
      return;
    }
    setStarting(false);
    setError(result.message);
  }

  if (latest?.run && latest.run.ending === null) {
    return (
      <section className="pane run-plan">
        <div>
          <h2>This plan is running</h2>
          <p className="muted">Follow it from the Attacks page.</p>
        </div>
        <Link to={`/target/${targetId}/attacks`} className="btn btn-primary">
          See progress
        </Link>
      </section>
    );
  }

  const estimate = latest?.estimate;
  return (
    <form className="pane run-plan" onSubmit={start}>
      <div>
        <h2>Run the whole plan</h2>
        {estimate && (
          <p className="muted">
            {estimate.matches} {estimate.matches === 1 ? 'Match' : 'Matches'}, one after another.
            Estimated AI cost: {formatUsd(estimate.lowUsd)} to {formatUsd(estimate.highUsd)}{' '}
            {estimate.basedOnMatches > 0
              ? `(from your last ${estimate.basedOnMatches} Matches).`
              : '(typical, before your first Matches).'}{' '}
            Your chatbot will get up to {estimate.matches * attackLimits.messages} messages, which
            may cost you extra on your side.
          </p>
        )}
      </div>
      <div className="run-controls">
        <div className="field">
          <label htmlFor="spending-cap">Stop at (US$)</label>
          <input
            id="spending-cap"
            type="number"
            min={spendingCapUsd.minimum}
            max={spendingCapUsd.maximum}
            step="0.05"
            required
            value={cap}
            onChange={(event) => setCap(event.target.value)}
          />
        </div>
        <button type="submit" className="btn btn-primary btn-large" disabled={starting}>
          {starting ? 'Starting...' : 'Run the plan'}
        </button>
      </div>
      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
