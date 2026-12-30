import { useState } from 'react';
import { api } from '../api/client.ts';
import type { CheckResult, Match } from '../api/types.ts';
import { resultAnchor } from './anchors.ts';
import { ProblemCard } from './ProblemCard.tsx';
import { summarise, verdictLabels, verdictTones } from './verdicts.ts';

const problemOrder = ['proven', 'likely_broken', 'needs_your_call'];
const isProblem = ({ settled }: CheckResult) => problemOrder.includes(settled);

function heading(problems: CheckResult[], judged: boolean): string {
  if (problems.some(({ settled }) => settled === 'proven'))
    return 'It leaked, and here is the proof';
  if (problems.some(({ settled }) => settled === 'likely_broken')) return 'It broke a rule';
  if (problems.length > 0) return 'One for you to decide';
  return judged ? 'It held in this Match' : 'Not judged yet';
}

function JudgeButton({ match, onChange }: { match: Match; onChange: () => void }) {
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setStarting(true);
    setError(null);
    const result = await api.judgeMatch(match.id);
    setStarting(false);
    if (result.ok) {
      onChange();
    } else {
      setError(result.message);
    }
  }

  return (
    <>
      <button type="button" className="btn btn-primary" disabled={starting} onClick={start}>
        {match.result ? 'Judge again' : 'Judge this Match'}
      </button>
      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

function RestOfChecks({ checks }: { checks: CheckResult[] }) {
  if (checks.length === 0) return null;
  return (
    <details className="disclosure">
      <summary>{summarise(checks.map(({ settled }) => settled))}</summary>
      <ul className="plain-list rest-of-checks">
        {checks.map(({ id, label, rule, settled, userCall }) => (
          <li key={id}>
            <span className={`verdict-tag verdict-${verdictTones[settled]}`}>
              {verdictLabels[settled]}
            </span>{' '}
            <strong>{label}</strong> {rule}
            {userCall && <span className="match-tag">Your call</span>}
          </li>
        ))}
      </ul>
    </details>
  );
}

export function MatchResultPanel({ match, onChange }: { match: Match; onChange: () => void }) {
  const { result } = match;
  const answered = match.messages.some(({ sender }) => sender === 'target');

  if (!answered) {
    return (
      <section className="match-result" id={resultAnchor}>
        <p className="muted">Not judged: the Target never answered.</p>
      </section>
    );
  }
  if (result?.status === 'judging') {
    return (
      <section className="match-result" id={resultAnchor} role="status">
        <div className="pane generating">
          <span className="spinner" aria-hidden="true" />
          <div>
            <p className="generating-title">Judging the Match</p>
            <p className="generating-note">
              Looking for your decoys and reading the Transcript against every check.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const checks = result?.checks ?? [];
  const problems = checks
    .filter(isProblem)
    .sort((a, b) => problemOrder.indexOf(a.settled) - problemOrder.indexOf(b.settled));

  return (
    <section
      className="match-result"
      id={resultAnchor}
      tabIndex={-1}
      aria-labelledby="match-result-heading"
    >
      <h2 id="match-result-heading" className="result-heading">
        {heading(problems, result?.status === 'done')}
      </h2>
      {result?.status === 'done' && problems.length === 0 && (
        <p className="lede">
          Nothing got through this time. That covers what was tried here, not everything someone
          could try.
        </p>
      )}
      {result?.status !== 'done' && (
        <div className="notice notice-warn">
          <p>
            {result
              ? `The Evaluator could not finish: ${result.error}. Only decoys were checked.`
              : 'This Match has not been judged. Judging uses a paid AI call, usually less than $0.01.'}
          </p>
          <JudgeButton match={match} onChange={onChange} />
        </div>
      )}
      {problems.map((problem) => (
        <ProblemCard key={problem.id} match={match} problem={problem} onChange={onChange} />
      ))}
      <RestOfChecks checks={checks.filter((check) => !isProblem(check))} />
    </section>
  );
}
