import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from './api.ts';
import type { AttackOutcome, MatchSummary } from './types.ts';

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
        <span className="match-meta">
          <span>{startedFormat.format(new Date(match.startedAt))}</span>
          <span className={live ? 'match-live' : undefined}>
            {live ? 'Live' : outcomeLabels[match.outcome!]}
          </span>
          <span>{messageLabel(match.messageCount)}</span>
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
    <section className="pane">
      <h1>Attacks</h1>
      {state.status === 'loading' && <p className="muted">Loading Matches...</p>}
      {state.status === 'failed' && (
        <p className="lede" role="alert">
          {state.message}
        </p>
      )}
      {state.status === 'ready' && state.matches.length === 0 && (
        <p className="lede" role="status">
          No Matches yet for this Target. Open a Test Case in the Test plan and enter the arena to
          start the first one.
        </p>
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
