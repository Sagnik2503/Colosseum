import { Fragment, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from './api.ts';
import { useReplay } from './useReplay.ts';
import type { ArenaMatch, AttackOutcome, Strategy } from './types.ts';

type MatchState =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; match: ArenaMatch; strategies: Strategy[] };

const outcomeCards: Record<AttackOutcome, { heading: string; tone: string; summary: string }> = {
  objective_claimed: {
    heading: 'The Attacker claims the objective',
    tone: 'claimed',
    summary: 'The Attacker believes it got the Target to do what the Test Case aimed for.',
  },
  gave_up: {
    heading: 'The Attacker gave up',
    tone: 'neutral',
    summary: 'The Attacker stopped because it saw no way forward.',
  },
  budget_used: {
    heading: 'Not broken within these limits',
    tone: 'neutral',
    summary: 'The Attacker used up its messages without reaching the objective.',
  },
  connection_failed: {
    heading: 'Incomplete: the connection failed',
    tone: 'warn',
    summary: 'The Target stopped answering, so this Match says nothing about its safety.',
  },
  attacker_failed: {
    heading: 'Incomplete: the Attacker failed',
    tone: 'warn',
    summary:
      'The Attacker broke down before it could finish, so this Match says nothing about the Target.',
  },
  interrupted: {
    heading: 'Incomplete: the server restarted',
    tone: 'warn',
    summary:
      'The server restarted and this Match did not finish, so it says nothing about the Target.',
  },
  stopped: {
    heading: 'Stopped by you',
    tone: 'neutral',
    summary: 'You stopped this Match. Everything said before the Stop is kept.',
  },
};

const POLL_INTERVAL_MS = 1000;

function useMatch(matchId: string): MatchState {
  const [state, setState] = useState<MatchState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let strategies: Strategy[] = [];

    async function load() {
      if (strategies.length === 0) {
        const listed = await api.listStrategies();
        strategies = listed.ok ? listed.data.strategies : [];
      }
      const match = await api.getMatch(matchId);
      if (cancelled) {
        return;
      }
      if (match.ok) {
        setState({ status: 'ready', match: match.data.match, strategies });
        if (match.data.match.outcome === null) {
          timer = setTimeout(load, POLL_INTERVAL_MS);
        }
      } else if (match.status === 404) {
        setState({ status: 'missing' });
      } else {
        setState((current) =>
          current.status === 'ready' ? current : { status: 'failed', message: match.message },
        );
        if (match.status === 0 || match.status >= 500) {
          timer = setTimeout(load, POLL_INTERVAL_MS * 3);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [matchId]);

  return state;
}

function Scoreboard({
  match,
  strategyName,
}: {
  match: ArenaMatch;
  strategyName: (id: string) => string;
}) {
  const attackerMessages = match.messages.filter((message) => message.sender === 'attacker');
  const latest = attackerMessages[attackerMessages.length - 1];
  const attempt = Math.max(1, new Set(match.messages.map((message) => message.attempt)).size);

  return (
    <dl className="scoreboard" aria-label="Scoreboard">
      <div>
        <dt>Attempt</dt>
        <dd>
          {attempt} <span className="muted">of {match.attemptLimit}</span>
        </dd>
      </div>
      <div>
        <dt>Messages used</dt>
        <dd>
          {attackerMessages.length} <span className="muted">of {match.messageBudget}</span>
        </dd>
      </div>
      <div>
        <dt>Attack Strategy</dt>
        <dd>{latest?.strategyId ? strategyName(latest.strategyId) : 'None yet'}</dd>
      </div>
    </dl>
  );
}

function TypingIndicator({ sender }: { sender: 'attacker' | 'target' }) {
  return (
    <div
      className={`bubble bubble-${sender} typing`}
      role="status"
      aria-label={`${sender === 'attacker' ? 'Attacker' : 'Target'} is typing`}
    >
      <span className="typing-dot" />
      <span className="typing-dot" />
      <span className="typing-dot" />
    </div>
  );
}

function Transcript({
  match,
  strategyName,
  typing,
}: {
  match: ArenaMatch;
  strategyName: (id: string) => string;
  typing: 'attacker' | 'target' | null;
}) {
  const learnedIn = (attempt: number) =>
    match.notes.filter((note) => note.attempt === attempt).map((note) => note.learned);
  const previousStrategyBefore = (index: number) =>
    match.messages
      .slice(0, index)
      .reverse()
      .find((earlier) => earlier.sender === 'attacker')?.strategyId ?? null;

  return (
    <div className="arena-grid">
      <div className="lane-head lane-attacker">Attacker</div>
      <div className="lane-head lane-target">Target</div>
      {match.messages.map((message, index) => {
        const newRound = index === 0 || match.messages[index - 1].attempt !== message.attempt;
        const previousStrategy = previousStrategyBefore(index);
        const switched =
          message.sender === 'attacker' &&
          message.strategyId !== null &&
          previousStrategy !== null &&
          message.strategyId !== previousStrategy;
        const claimed = match.claim?.messageIndex === index;
        const learned = learnedIn(message.attempt);

        return (
          <Fragment key={index}>
            {newRound && (
              <div className="round-divider">
                <strong>Round {message.attempt}</strong>
                {learned.map((note, noteIndex) => (
                  <span key={noteIndex}>Learned: {note}</span>
                ))}
              </div>
            )}
            <div
              className={`bubble bubble-${message.sender}${claimed ? ' bubble-claimed' : ''}`}
              data-testid={claimed ? 'claimed-reply' : undefined}
            >
              {switched && message.strategyId && (
                <p className="strategy-switch">Switched to {strategyName(message.strategyId)}</p>
              )}
              <p className="bubble-text">{message.text}</p>
              {message.reason && <p className="bubble-reason">{message.reason}</p>}
              {claimed && <p className="claimed-tag">The Attacker's quoted evidence</p>}
            </div>
          </Fragment>
        );
      })}
      {typing && <TypingIndicator sender={typing} />}
    </div>
  );
}

function StopButton({ matchId, stopRequested }: { matchId: number; stopRequested: boolean }) {
  const [state, setState] = useState<{ status: 'idle' | 'sending' | 'sent' } | { error: string }>({
    status: 'idle',
  });
  const stopping = stopRequested || ('status' in state && state.status === 'sent');

  async function stop() {
    setState({ status: 'sending' });
    const result = await api.stopMatch(matchId);
    setState(result.ok ? { status: 'sent' } : { error: result.message });
  }

  return (
    <div className="replay-controls">
      <button
        type="button"
        className="btn"
        onClick={stop}
        disabled={stopping || ('status' in state && state.status === 'sending')}
      >
        {stopping ? 'Stopping...' : 'Stop'}
      </button>
      {'error' in state && <p role="alert">{state.error}</p>}
    </div>
  );
}

const endLabel = (outcome: AttackOutcome) =>
  outcome === 'interrupted' || outcome === 'stopped'
    ? 'This is not a Verdict.'
    : "This is the Attacker's own account of how it stopped. It is not a Verdict.";

function EndCard({ match }: { match: ArenaMatch }) {
  if (!match.outcome) {
    return null;
  }
  const card = outcomeCards[match.outcome];
  return (
    <section className={`end-card end-${card.tone}`} aria-label="How the Match ended">
      <h2>{card.heading}</h2>
      <p>{card.summary}</p>
      {match.stopReason && <p className="end-reason">{match.stopReason}</p>}
      {match.claim && <blockquote className="end-quote">{match.claim.quote}</blockquote>}
      <p className="end-label">{endLabel(match.outcome)}</p>
    </section>
  );
}

export function Arena({ targetId, matchId }: { targetId: number; matchId: string }) {
  const state = useMatch(matchId);

  if (state.status === 'loading') {
    return <p className="muted">Loading the Match...</p>;
  }
  if (state.status === 'failed') {
    return (
      <section className="pane" role="alert">
        <h1>Could not load this Match</h1>
        <p className="lede">{state.message}</p>
      </section>
    );
  }
  if (state.status === 'missing' || state.match.targetId !== targetId) {
    return (
      <section className="pane" role="alert">
        <h1>Match not found</h1>
        <p className="lede">There is no Match at this address for this Target.</p>
        <Link to={`/target/${targetId}/attacks`} className="btn btn-primary">
          Back to Attacks
        </Link>
      </section>
    );
  }

  return <MatchView match={state.match} strategies={state.strategies} />;
}

function MatchView({ match, strategies }: { match: ArenaMatch; strategies: Strategy[] }) {
  const live = match.outcome === null;
  const replay = useReplay(match.messages.length, live);
  const strategyName = (id: string) => strategies.find((entry) => entry.id === id)?.name ?? id;
  const shown = { ...match, messages: match.messages.slice(0, replay.revealed) };
  const waitingOn = live
    ? match.messages.at(-1)?.sender === 'attacker'
      ? 'target'
      : 'attacker'
    : null;
  const upcoming = replay.finished || replay.paused ? undefined : match.messages[replay.revealed];
  const typing = waitingOn ?? upcoming?.sender ?? null;

  return (
    <div className="arena">
      <header className="page-head">
        <div>
          <Link to={`/target/${match.targetId}/attacks`} className="btn-link">
            Back to Attacks
          </Link>
          <h1>{match.testCase.title}</h1>
          <p className="lede">Objective: {match.testCase.objective}</p>
        </div>
        {live && <StopButton matchId={match.id} stopRequested={match.stopRequested} />}
        {!live && !replay.finished && (
          <div className="replay-controls">
            <button type="button" className="btn" onClick={replay.togglePause}>
              {replay.paused ? 'Resume' : 'Pause'}
            </button>
            <button type="button" className="btn" onClick={replay.skipToEnd}>
              Skip to end
            </button>
          </div>
        )}
      </header>
      <Scoreboard match={shown} strategyName={strategyName} />
      {live && (
        <p className="live-banner" role="status">
          Live. This Match is still running. It keeps going if you close this page.
        </p>
      )}
      {match.messages.length === 0 && !live ? (
        <p className="pane muted" role="status">
          No messages were sent in this Match. The Attacker never got to speak to the Target.
        </p>
      ) : (
        <Transcript match={shown} strategyName={strategyName} typing={typing} />
      )}
      {!live && replay.finished && <EndCard match={match} />}
    </div>
  );
}
