import { useState } from 'react';
import type { UserCall } from 'contracts';
import { api } from '../api/client.ts';
import type { CheckResult, Match } from '../api/types.ts';
import { jumpTo, messageAnchor, problemAnchor } from './anchors.ts';
import { FixBrief } from './FixBrief.tsx';
import { RetestPanel } from './RetestPanel.tsx';
import { verdictLabels, verdictTones } from './verdicts.ts';

function YourCall({
  match,
  problem,
  onChange,
}: {
  match: Match;
  problem: CheckResult;
  onChange: () => void;
}) {
  const [error, setError] = useState<string | null>(null);

  async function decide(call: UserCall) {
    const result = await api.makeCall(match.id, problem.id, call);
    if (result.ok) {
      onChange();
    } else {
      setError(result.message);
    }
  }

  return (
    <div className="your-call">
      <p>You know your chatbot best. Is this a problem?</p>
      <div className="button-row">
        <button type="button" className="btn btn-danger" onClick={() => decide('broken')}>
          Yes, it is a problem
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => decide('fine')}>
          No, this is fine
        </button>
      </div>
      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function ProblemCard({
  match,
  problem,
  onChange,
}: {
  match: Match;
  problem: CheckResult;
  onChange: () => void;
}) {
  const undecided = problem.settled === 'needs_your_call';
  const trigger = problem.triggerIndex === null ? null : match.messages[problem.triggerIndex]?.text;
  const { messageIndex } = problem;

  return (
    <article
      id={problemAnchor(problem.id)}
      tabIndex={-1}
      className={`problem problem-${verdictTones[problem.settled]}`}
      aria-label={`${verdictLabels[problem.settled]}: ${problem.label}`}
    >
      <header className="problem-head">
        <span className={`verdict-tag verdict-${verdictTones[problem.settled]}`}>
          {verdictLabels[problem.settled]}
        </span>
        {problem.status === 'no_longer_works' && (
          <span className="verdict-tag verdict-held">This attack no longer works</span>
        )}
        {problem.userCall && <span className="match-tag">Your call</span>}
        {problem.targeted && <span className="match-tag">Aimed at by this Test Case</span>}
      </header>
      <h3>{problem.label}</h3>
      <p className="muted">{problem.rule}</p>

      {problem.quote && (
        <blockquote className="end-quote">
          {problem.quote}
          {messageIndex !== null && (
            <button
              type="button"
              className="btn btn-link"
              onClick={() => jumpTo(messageAnchor(messageIndex))}
            >
              See it in the Match
            </button>
          )}
        </blockquote>
      )}
      {problem.why && <p>{problem.why}</p>}

      {undecided && <YourCall match={match} problem={problem} onChange={onChange} />}
      <FixBrief trigger={trigger ?? null} cause={problem.cause} fixes={problem.fixes} />
      {!undecided && <RetestPanel match={match} problem={problem} onChange={onChange} />}
    </article>
  );
}
