import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api/client.ts';
import type { PlanRun } from '../api/types.ts';
import { describeSpending, formatUsd } from '../results/money.ts';

const endings: Record<NonNullable<PlanRun['ending']>, string> = {
  finished: 'Run finished',
  stopped: 'Run stopped',
  cap_reached: 'Run stopped at your spending cap',
  failed: 'Run ended early',
  interrupted: 'Run interrupted',
};

export function RunProgress({ targetId, run }: { targetId: number; run: PlanRun }) {
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const live = run.matches.find(({ outcome }) => outcome === null);
  const played = run.matches.length;

  async function stop() {
    setStopping(true);
    setError(null);
    const result = await api.stopRun(targetId, run.id);
    if (!result.ok) {
      setStopping(false);
      setError(result.message);
    }
  }

  return (
    <section className="pane run-progress" aria-label="Test Plan run">
      <div className="run-line">
        <div role="status">
          <h2>
            {run.ending === null
              ? `Running Test Case ${Math.max(1, played)} of ${run.testCaseCount}`
              : endings[run.ending]}
          </h2>
          <p className="muted">
            {run.ending === null
              ? 'Keeps running if you close this page. '
              : `${run.endReason} ${played} of ${run.testCaseCount} played. `}
            Spent {describeSpending(run.spentUsd)} of {formatUsd(run.capUsd)}.
          </p>
        </div>
        {run.ending === null && (
          <div className="button-row">
            {live && (
              <Link to={`/target/${targetId}/attacks/${live.attackId}`} className="btn btn-primary">
                Watch live
              </Link>
            )}
            <button
              type="button"
              className="btn btn-danger"
              disabled={stopping || run.stopRequested}
              onClick={stop}
            >
              {stopping || run.stopRequested ? 'Stopping...' : 'Stop the run'}
            </button>
          </div>
        )}
      </div>
      <progress value={live ? played - 1 : played} max={run.testCaseCount} aria-label="Progress" />
      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
