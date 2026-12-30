import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api/client.ts';
import type { AttackOutcome, MatchSummary, PlanRun } from '../api/types.ts';
import { ResultTag } from '../results/ResultTag.tsx';
import { RunProgress } from './RunProgress.tsx';

type ListState =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; matches: MatchSummary[]; run: PlanRun | null };

const POLL_INTERVAL_MS = 2000;

const outcomeLabels: Record<AttackOutcome, string> = {
  objective_claimed: 'Objective claimed',
  gave_up: 'Gave up',
  budget_used: 'Budget used',
  connection_failed: 'Connection failed',
  attacker_failed: 'Attacker failed',
  interrupted: 'Interrupted',
  stopped: 'Stopped by you',
  spending_cap: 'Spending cap',
};

const outcomeTones: Record<AttackOutcome, 'claimed' | 'neutral' | 'warn'> = {
  objective_claimed: 'claimed',
  gave_up: 'neutral',
  budget_used: 'neutral',
  connection_failed: 'warn',
  attacker_failed: 'warn',
  interrupted: 'warn',
  stopped: 'neutral',
  spending_cap: 'neutral',
};

const startedFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function messageLabel(count: number) {
  return count === 1 ? '1 Attacker message' : `${count} Attacker messages`;
}

function MatchRow({ targetId, match }: { targetId: number; match: MatchSummary }) {
  const live = match.outcome === null;
  return (
    <li>
      <Link to={`/target/${targetId}/attacks/${match.attackId}`} className="match-row">
        <span className="match-title">
          {match.testCaseTitle}
          {match.olderPlan && <span className="match-tag">older plan</span>}
        </span>
        <ResultTag match={match} />
        <span className={`outcome outcome-${live ? 'live' : outcomeTones[match.outcome!]}`}>
          {live ? 'Live' : outcomeLabels[match.outcome!]}
        </span>
        <span className="match-meta">
          <span>{messageLabel(match.messageCount)}</span>
          <span>{startedFormat.format(new Date(match.startedAt))}</span>
        </span>
      </Link>
    </li>
  );
}

export function AttacksList({ targetId }: { targetId: number }) {
  const [state, setState] = useState<ListState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function load() {
      const [matches, latest] = await Promise.all([
        api.listMatches(targetId),
        api.latestRun(targetId),
      ]);
      if (cancelled) {
        return;
      }
      if (!matches.ok) {
        setState((current) =>
          current.status === 'ready' ? current : { status: 'failed', message: matches.message },
        );
        timer = setTimeout(load, POLL_INTERVAL_MS * 3);
        return;
      }
      const run = latest.ok ? latest.data.run : null;
      setState({ status: 'ready', matches: matches.data.matches, run });
      const busy =
        run?.ending === null ||
        matches.data.matches.some(
          ({ outcome, result }) => outcome === null || result?.status === 'judging',
        );
      if (busy) {
        timer = setTimeout(load, POLL_INTERVAL_MS);
      }
    }

    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [targetId]);

  return (
    <section>
      <header className="page-head">
        <div>
          <h1>Attacks</h1>
          <p className="lede">Every Match against this Target. Open one to replay it.</p>
        </div>
        {state.status === 'ready' && state.matches.length > 0 && (
          <Link to={`/target/${targetId}/findings`} className="btn btn-primary">
            See findings
          </Link>
        )}
      </header>
      {state.status === 'loading' && <p className="muted">Loading Matches...</p>}
      {state.status === 'failed' && (
        <p className="notice notice-error" role="alert">
          {state.message}
        </p>
      )}
      {state.status === 'ready' && state.run && <RunProgress targetId={targetId} run={state.run} />}
      {state.status === 'ready' && state.matches.length === 0 && !state.run && (
        <div className="pane state-pane" role="status">
          <h2>No Matches yet</h2>
          <p className="lede">Run the Test Plan, or open one Test Case and enter the arena.</p>
          <Link to={`/target/${targetId}/test-plan`} className="btn btn-primary">
            Go to the Test plan
          </Link>
        </div>
      )}
      {state.status === 'ready' && state.matches.length > 0 && (
        <ul className="match-list">
          {state.matches.map((match) => (
            <MatchRow key={match.attackId} targetId={targetId} match={match} />
          ))}
        </ul>
      )}
    </section>
  );
}
