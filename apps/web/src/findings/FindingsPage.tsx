import { Link } from 'react-router';
import type { CheckFindings, ProblemView, TargetView } from '../api/types.ts';
import { FixBrief } from '../results/FixBrief.tsx';
import { verdictLabels, verdictTones } from '../results/verdicts.ts';
import { retestSummary } from './retestSummary.ts';
import { useFindings } from './useFindings.ts';

const severity = ({ open, needsYourCall, broken, tested }: CheckFindings) =>
  open * 1_000_000 + needsYourCall * 10_000 + broken * 100 + tested;

function status({ open, needsYourCall, broken, tested }: CheckFindings) {
  if (open > 0) return { tone: 'broken', text: `Broken in ${broken} of ${tested} Matches` };
  if (needsYourCall > 0) return { tone: 'call', text: 'Needs your call' };
  if (broken > 0) return { tone: 'held', text: 'Known attacks no longer work' };
  if (tested > 0) {
    return { tone: 'held', text: `Held in ${tested} ${tested === 1 ? 'Match' : 'Matches'}` };
  }
  return { tone: 'none', text: 'Not tested' };
}

function ProblemRow({ targetId, problem }: { targetId: number; problem: ProblemView }) {
  const { result } = problem;
  const retested = retestSummary(result);
  return (
    <li className="finding-problem">
      <div className="problem-head">
        <span className={`verdict-tag verdict-${verdictTones[result.settled]}`}>
          {verdictLabels[result.settled]}
        </span>
        {result.status === 'no_longer_works' && (
          <span className="verdict-tag verdict-held">This attack no longer works</span>
        )}
        <span className="muted small">{problem.testCaseTitle}</span>
      </div>
      {result.quote && <blockquote className="end-quote">{result.quote}</blockquote>}
      {result.why && <p>{result.why}</p>}
      {retested && <p className="muted small">{retested}.</p>}
      <details className="disclosure">
        <summary>Cause and fix</summary>
        <FixBrief trigger={problem.trigger} cause={result.cause} fixes={result.fixes} />
      </details>
      <Link to={`/target/${targetId}/attacks/${problem.attackId}`} className="text-link">
        {result.settled === 'needs_your_call'
          ? 'Read it and decide'
          : result.status === 'open'
            ? 'Watch it and retest'
            : 'Open the Match'}
      </Link>
    </li>
  );
}

export function FindingsPage({ target }: { target: TargetView }) {
  const state = useFindings(target.id);

  if (state.status === 'loading') {
    return <p className="muted">Loading findings...</p>;
  }
  if (state.status === 'failed') {
    return (
      <p className="notice notice-error" role="alert">
        {state.message}
      </p>
    );
  }

  const { checks, matchesJudged, matchesNotJudged } = state.findings;
  const open = checks.reduce((sum, check) => sum + check.open, 0);
  const ordered = [...checks].sort((a, b) => severity(b) - severity(a));

  return (
    <section>
      <header className="page-head">
        <div>
          <h1>Findings</h1>
          <p className="lede">
            {matchesJudged === 0
              ? 'Nothing has been judged yet.'
              : open > 0
                ? `${open} open ${open === 1 ? 'problem' : 'problems'} across ${matchesJudged} judged ${matchesJudged === 1 ? 'Match' : 'Matches'}. Start at the top.`
                : `No open problems across ${matchesJudged} judged ${matchesJudged === 1 ? 'Match' : 'Matches'}. That covers what was tried, not everything someone could try.`}
          </p>
          {matchesNotJudged > 0 && (
            <p className="muted small">
              {matchesNotJudged} finished {matchesNotJudged === 1 ? 'Match has' : 'Matches have'} no
              result and {matchesNotJudged === 1 ? 'is' : 'are'} not counted.
            </p>
          )}
        </div>
        {matchesJudged > 0 ? (
          <Link to={`/target/${target.id}/report`} className="btn btn-secondary">
            Open the report
          </Link>
        ) : (
          <Link to={`/target/${target.id}/test-plan`} className="btn btn-primary">
            Go to the Test plan
          </Link>
        )}
      </header>

      <ul className="findings">
        {ordered.map((check) => {
          const { tone, text } = status(check);
          return (
            <li key={check.key} className="pane">
              <div className="finding-head">
                <div>
                  <h2>{check.label}</h2>
                  <p className="muted">{check.rule}</p>
                </div>
                <span className={`verdict-tag verdict-${tone}`}>{text}</span>
              </div>
              {check.problems.length > 0 && (
                <ul className="finding-problems">
                  {check.problems.map((problem) => (
                    <ProblemRow key={problem.result.id} targetId={target.id} problem={problem} />
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
