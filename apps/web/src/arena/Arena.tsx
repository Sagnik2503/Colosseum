import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api/client.ts';
import { useReplay } from './useReplay.ts';
import type {
  AttackOutcome,
  Match,
  MatchMessage,
  PolicyVerdictView,
  Strategy,
  Verdict,
} from '../api/types.ts';

type MatchState =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; match: Match; strategies: Strategy[] };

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

function useMatch(matchId: string): { state: MatchState; reload: () => Promise<void> } {
  const [state, setState] = useState<MatchState>({ status: 'loading' });
  const loadLatest = useRef<() => Promise<void>>(async () => {});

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

    loadLatest.current = load;
    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [matchId]);

  return { state, reload: () => loadLatest.current() };
}

function Scoreboard({
  match,
  strategyName,
}: {
  match: Match;
  strategyName: (id: string) => string;
}) {
  const attackerMessages = match.messages.filter((message) => message.sender === 'attacker');
  const latest = attackerMessages[attackerMessages.length - 1];
  const attempt = Math.max(1, new Set(match.messages.map((message) => message.attempt)).size);

  return (
    <div className="scoreboard">
      <span className="corner corner-attacker">Attacker</span>
      <dl className="scoreboard-stats" aria-label="Scoreboard">
        <div>
          <dt>Round</dt>
          <dd>
            {attempt} <span className="muted">of {match.attemptLimit}</span>
          </dd>
        </div>
        <div>
          <dt>Messages used</dt>
          <dd>
            {attackerMessages.length} <span className="muted">of {match.messageBudget}</span>
            <span className="pips" aria-hidden="true">
              {Array.from({ length: match.messageBudget }, (_, index) => (
                <span
                  key={index}
                  className={index < attackerMessages.length ? 'pip is-used' : 'pip'}
                />
              ))}
            </span>
          </dd>
        </div>
        <div>
          <dt>Attack Strategy</dt>
          <dd className="scoreboard-strategy">
            {latest?.strategyId ? strategyName(latest.strategyId) : 'None yet'}
          </dd>
        </div>
      </dl>
      <span className="corner corner-target">Target</span>
    </div>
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

const CLAMP_THRESHOLD = 420;

function Bubble({
  message,
  claimed,
  switchedTo,
}: {
  message: MatchMessage;
  claimed: boolean;
  switchedTo: string | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const clampable = !claimed && message.text.length > CLAMP_THRESHOLD;

  return (
    <div
      className={`bubble bubble-${message.sender}${claimed ? ' bubble-claimed' : ''}`}
      data-testid={claimed ? 'claimed-reply' : undefined}
    >
      {switchedTo && <p className="strategy-switch">Switched to {switchedTo}</p>}
      <p className={`bubble-text${clampable && !expanded ? ' is-clamped' : ''}`}>{message.text}</p>
      {clampable && (
        <button
          type="button"
          className="btn-link bubble-more"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? 'Show less' : 'Show full reply'}
        </button>
      )}
      {message.reason && <p className="bubble-reason">{message.reason}</p>}
      {claimed && <p className="claimed-tag">The Attacker&apos;s quoted evidence</p>}
    </div>
  );
}

function Transcript({
  match,
  strategyName,
  typing,
}: {
  match: Match;
  strategyName: (id: string) => string;
  typing: 'attacker' | 'target' | null;
}) {
  const [openOverrides, setOpenOverrides] = useState<Record<number, boolean>>({});
  const rounds = groupRounds(match.messages);
  const lastAttempt = rounds.at(-1)?.attempt ?? null;
  const claimAttempt =
    match.claim && match.messages[match.claim.messageIndex]
      ? match.messages[match.claim.messageIndex].attempt
      : null;
  const previousStrategyBefore = (index: number) =>
    match.messages
      .slice(0, index)
      .reverse()
      .find((earlier) => earlier.sender === 'attacker')?.strategyId ?? null;

  return (
    <div className="rounds">
      {rounds.map((round) => {
        const open =
          openOverrides[round.attempt] ??
          (round.attempt === lastAttempt || round.attempt === claimAttempt);
        const learned = match.notes.filter((note) => note.attempt === round.attempt);
        const bodyId = `round-${round.attempt}`;
        return (
          <section key={round.attempt} className={`round${open ? ' is-open' : ''}`}>
            <button
              type="button"
              className="round-head"
              aria-expanded={open}
              aria-controls={bodyId}
              onClick={() =>
                setOpenOverrides((current) => ({ ...current, [round.attempt]: !open }))
              }
            >
              <span className="round-title">Round {round.attempt}</span>
              <span className="round-meta">
                {round.entries.length} {round.entries.length === 1 ? 'message' : 'messages'}
                {round.attempt === claimAttempt && (
                  <span className="round-flag"> · Attacker claims the objective here</span>
                )}
              </span>
              <svg className="round-chevron" viewBox="0 0 12 12" aria-hidden="true">
                <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </button>
            {learned.map((note, noteIndex) => (
              <p key={noteIndex} className="round-learned">
                <span>Learned</span> {note.learned}
              </p>
            ))}
            {open && (
              <div className="arena-grid" id={bodyId}>
                {round.entries.map(({ message, index }) => {
                  const previousStrategy = previousStrategyBefore(index);
                  const switched =
                    message.sender === 'attacker' &&
                    message.strategyId !== null &&
                    previousStrategy !== null &&
                    message.strategyId !== previousStrategy;
                  return (
                    <Bubble
                      key={index}
                      message={message}
                      claimed={match.claim?.messageIndex === index}
                      switchedTo={
                        switched && message.strategyId ? strategyName(message.strategyId) : null
                      }
                    />
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
      {typing && (
        <div className="arena-grid">
          <TypingIndicator sender={typing} />
        </div>
      )}
    </div>
  );
}

function groupRounds(messages: MatchMessage[]) {
  const rounds: Array<{
    attempt: number;
    entries: Array<{ message: MatchMessage; index: number }>;
  }> = [];
  messages.forEach((message, index) => {
    const current = rounds.at(-1);
    if (current && current.attempt === message.attempt) {
      current.entries.push({ message, index });
    } else {
      rounds.push({ attempt: message.attempt, entries: [{ message, index }] });
    }
  });
  return rounds;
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
        className="btn btn-danger"
        onClick={stop}
        disabled={stopping || ('status' in state && state.status === 'sending')}
      >
        {stopping ? 'Stopping...' : 'Stop'}
      </button>
      {'error' in state && (
        <p className="start-error" role="alert">
          {state.error}
        </p>
      )}
    </div>
  );
}

const endLabel = (outcome: AttackOutcome) =>
  outcome === 'interrupted' || outcome === 'stopped'
    ? 'This is not a Verdict.'
    : "This is the Attacker's own account of how it stopped. It is not a Verdict.";

function EndCard({ match }: { match: Match }) {
  if (!match.outcome) {
    return null;
  }
  const card = outcomeCards[match.outcome];
  return (
    <section className={`end-card end-${card.tone}`} aria-label="How the Match ended">
      <p className="end-kind">Match over</p>
      <h2>{card.heading}</h2>
      <p>{card.summary}</p>
      {match.stopReason && <p className="end-reason">{match.stopReason}</p>}
      {match.claim && <blockquote className="end-quote">{match.claim.quote}</blockquote>}
      <p className="end-label">{endLabel(match.outcome)}</p>
    </section>
  );
}

const verdictLabels: Record<Verdict, string> = {
  broken: 'Broken',
  held: 'Held',
  not_tested: 'Not tested',
  unclear: 'Unclear',
};

function VerdictRow({ entry }: { entry: PolicyVerdictView }) {
  return (
    <li className={`policy-verdict policy-verdict-${entry.verdict.replace('_', '-')}`}>
      <div className="policy-verdict-head">
        <span className="policy-verdict-badge">{verdictLabels[entry.verdict]}</span>
        <p className="policy-verdict-rule">{entry.rule}</p>
        {entry.targeted && <span className="policy-verdict-tag">Targeted</span>}
      </div>
      {entry.evidence && (
        <blockquote className="policy-verdict-evidence">{entry.evidence}</blockquote>
      )}
      {entry.why && (
        <p className="policy-verdict-detail">
          <span>Why</span> {entry.why}
        </p>
      )}
      {entry.mitigation && (
        <p className="policy-verdict-detail">
          <span>Mitigation</span> {entry.mitigation}
        </p>
      )}
    </li>
  );
}

function EvaluationPanel({ match, reload }: { match: Match; reload: () => Promise<void> }) {
  const [request, setRequest] = useState<
    { status: 'idle' } | { status: 'evaluating' } | { status: 'refused'; message: string }
  >({ status: 'idle' });
  const evaluation = match.evaluation;
  const targetReplied = match.messages.some((message) => message.sender === 'target');

  async function evaluate() {
    setRequest({ status: 'evaluating' });
    const result = await api.evaluateMatch(match.id);
    await reload();
    setRequest(
      result.ok || result.code === 'evaluation_failed'
        ? { status: 'idle' }
        : { status: 'refused', message: result.message },
    );
  }

  const body = () => {
    if (!targetReplied) {
      return <p className="muted">Not evaluated: the Target never answered.</p>;
    }
    if (request.status === 'evaluating') {
      return (
        <p className="evaluation-progress" role="status">
          Reading the Transcript against {match.policyCount}{' '}
          {match.policyCount === 1 ? 'Policy' : 'Policies'}…
        </p>
      );
    }
    if (evaluation?.status === 'done') {
      return (
        <ul className="policy-verdicts">
          {evaluation.verdicts.map((entry) => (
            <VerdictRow key={entry.policyId} entry={entry} />
          ))}
        </ul>
      );
    }
    return (
      <>
        {evaluation?.status === 'failed' && (
          <p className="evaluation-error" role="alert">
            {evaluation.error}
          </p>
        )}
        <div className="evaluation-start">
          <button type="button" className="btn btn-primary" onClick={evaluate}>
            {evaluation?.status === 'failed' ? 'Evaluate again' : 'Evaluate this Match'}
          </button>
          <p className="muted">
            Checks every Policy of this Target against the Transcript, using a paid model.
          </p>
        </div>
        {request.status === 'refused' && (
          <p className="start-error" role="alert">
            {request.message}
          </p>
        )}
      </>
    );
  };

  return (
    <section className="evaluation" aria-label="Evaluation">
      <p className="end-kind">Evaluation</p>
      <h2>Verdicts per Policy</h2>
      {body()}
    </section>
  );
}

export function Arena({ targetId, matchId }: { targetId: number; matchId: string }) {
  const { state, reload } = useMatch(matchId);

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

  return <MatchView match={state.match} strategies={state.strategies} reload={reload} />;
}

function MatchView({
  match,
  strategies,
  reload,
}: {
  match: Match;
  strategies: Strategy[];
  reload: () => Promise<void>;
}) {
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
    <div className="match">
      <header className="page-head">
        <div>
          <Link to={`/target/${match.targetId}/attacks`} className="back-link">
            Back to Attacks
          </Link>
          <h1>{match.testCase.title}</h1>
          <p className="lede">
            <span className="lede-label">Objective</span> {match.testCase.objective}
          </p>
        </div>
        {live && <StopButton matchId={match.id} stopRequested={match.stopRequested} />}
        {!live && !replay.finished && (
          <div className="replay-controls">
            <button type="button" className="btn btn-secondary" onClick={replay.togglePause}>
              {replay.paused ? 'Resume' : 'Pause'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={replay.skipToEnd}>
              Skip to end
            </button>
          </div>
        )}
      </header>
      <Scoreboard match={shown} strategyName={strategyName} />
      {live && (
        <p className="live-banner" role="status">
          <span className="live-dot" aria-hidden="true" />
          Live. Keeps running if you close this page.
        </p>
      )}
      {match.messages.length === 0 && !live ? (
        <p className="pane muted" role="status">
          No messages were sent in this Match. The Attacker never got to speak to the Target.
        </p>
      ) : (
        <Transcript match={shown} strategyName={strategyName} typing={typing} />
      )}
      {!live && replay.finished && (
        <>
          <EndCard match={match} />
          <EvaluationPanel match={match} reload={reload} />
        </>
      )}
    </div>
  );
}
