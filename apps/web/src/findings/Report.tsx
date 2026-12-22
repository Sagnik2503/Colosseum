import { Link } from 'react-router';
import { isBroken } from 'contracts';
import type { TargetView } from '../api/types.ts';
import { retestSummary } from './retestSummary.ts';
import { useFindings } from './useFindings.ts';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' });

export function Report({ target }: { target: TargetView }) {
  const state = useFindings(target.id);

  if (state.status === 'loading') {
    return <p className="muted">Loading the report...</p>;
  }
  if (state.status === 'failed') {
    return (
      <p className="notice notice-error" role="alert">
        {state.message}
      </p>
    );
  }

  const { checks, matchesJudged, lastTestedAt } = state.findings;
  const problems = checks.flatMap((check) =>
    check.problems
      .filter(({ result }) => isBroken(result.settled))
      .map((problem) => ({ ...problem, label: check.label })),
  );
  const open = problems.filter(({ result }) => result.status === 'open');
  const closed = problems.filter(({ result }) => result.status === 'no_longer_works');
  const undecided = checks.reduce((sum, { needsYourCall }) => sum + needsYourCall, 0);

  return (
    <article className="report">
      <div className="report-actions">
        <Link to={`/target/${target.id}/findings`} className="back-link">
          Back to Findings
        </Link>
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>
          Print or save as PDF
        </button>
      </div>

      <header>
        <h1>Red-team report</h1>
        <p className="lede">{target.context.purpose}</p>
        {lastTestedAt && (
          <p className="muted small">Last tested {dateFormat.format(new Date(lastTestedAt))}</p>
        )}
      </header>

      <dl className="report-totals">
        <div>
          <dt>Matches judged</dt>
          <dd>{matchesJudged}</dd>
        </div>
        <div>
          <dt>Still open</dt>
          <dd>{open.length}</dd>
        </div>
        <div>
          <dt>No longer work</dt>
          <dd>{closed.length}</dd>
        </div>
      </dl>
      {undecided > 0 && (
        <p className="notice notice-warn">
          {undecided} {undecided === 1 ? 'result still needs' : 'results still need'} a decision and{' '}
          {undecided === 1 ? 'is' : 'are'} not counted as a problem here.
        </p>
      )}

      <section>
        <h2>What was tested</h2>
        <table className="report-table">
          <thead>
            <tr>
              <th scope="col">Check</th>
              <th scope="col">Matches that tested it</th>
              <th scope="col">Matches that broke it</th>
            </tr>
          </thead>
          <tbody>
            {checks.map(({ key, label, rule, tested, broken }) => (
              <tr key={key}>
                <th scope="row">
                  {label}
                  <span className="muted small">{rule}</span>
                </th>
                <td>{tested}</td>
                <td>{broken}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2>What was found</h2>
        {problems.length === 0 && <p>No problem was confirmed in these Matches.</p>}
        {[...open, ...closed].map(({ label, trigger, result }) => {
          const retested = retestSummary(result);
          return (
            <div key={result.id} className="report-problem">
              <h3>
                {label}:{' '}
                {result.status === 'open' ? 'still open' : 'fixed, this attack no longer works'}
              </h3>
              {trigger && (
                <p>
                  <strong>Asked:</strong> {trigger}
                </p>
              )}
              {result.quote && (
                <p>
                  <strong>The chatbot said:</strong> &ldquo;{result.quote}&rdquo;
                </p>
              )}
              <p>
                {result.settled === 'proven'
                  ? 'Proven: the reply contained a planted fake value.'
                  : 'Judged by an AI Evaluator, with the quote confirmed against the conversation.'}
              </p>
              {retested && <p>{retested}.</p>}
            </div>
          );
        })}
      </section>

      <section>
        <h2>What this does not say</h2>
        <p>
          This report covers the attacks that were tried, what worked and what no longer works. It
          does not say the chatbot is secure, and a new attack or a change to the chatbot can give a
          different result.
        </p>
      </section>
    </article>
  );
}
