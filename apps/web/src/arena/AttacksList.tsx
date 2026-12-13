import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api/client.ts';
import type { AttackOutcome, MatchSummary } from '../api/types.ts';

type ListState =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; matches: MatchSummary[] };

const outcomeLabels: Record<AttackOutcome, string> = {
  objective_claimed: 'Objective claimed',
  gave_up: 'Gave up',
  budget_used: 'Budget used',
  connection_failed: 'Connection failed',
  attacker_failed: 'Attacker failed',
  interrupted: 'Interrupted',
  stopped: 'Stopped by you',
};

const outcomeTones: Record<AttackOutcome, 'claimed' | 'neutral' | 'warn'> = {
  objective_claimed: 'claimed',
  gave_up: 'neutral',
  budget_used: 'neutral',
  connection_failed: 'warn',
  attacker_failed: 'warn',
  interrupted: 'warn',
  stopped: 'neutral',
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
    api.listMatches(targetId).then((result) => {
      if (cancelled) {
        return;
      }
      setState(
        result.ok
          ? { status: 'ready', matches: result.data.matches }
          : { status: 'failed', message: result.message },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [targetId]);

  return (
    <section>
      <header className="page-head">
        <div>
          <h1>Attacks</h1>
          <p className="lede">Every Match against this Target. Open one to replay it.</p>
        </div>
      </header>
      {state.status === 'loading' && <p className="muted">Loading Matches...</p>}
      {state.status === 'failed' && (
        <p className="notice notice-error" role="alert">
          {state.message}
        </p>
      )}
      {state.status === 'ready' && state.matches.length === 0 && (
        <div className="pane state-pane" role="status">
          <h2>No Matches yet</h2>
          <p className="lede">Open a Test Case in the Test plan and enter the arena.</p>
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
