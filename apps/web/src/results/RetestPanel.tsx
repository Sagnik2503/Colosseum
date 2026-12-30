import { useState } from 'react';
import { Link } from 'react-router';
import { isBroken, type RetestPhase, type Verdict } from 'contracts';
import { api } from '../api/client.ts';
import type { CheckResult, Match, RetestView } from '../api/types.ts';
import { verdictLabels, verdictTones } from './verdicts.ts';

const phaseLabels: Record<RetestPhase, string> = {
  before: 'Before the fix',
  after: 'After the fix',
};

const unreliableAt = 2;

function rarelyWorkedBefore(retests: RetestView[]): boolean {
  const before = retests
    .filter(({ phase, status }) => phase === 'before' && status === 'done')
    .at(-1);
  if (!before) return false;
  return before.runs.filter(({ verdict }) => isBroken(verdict)).length <= unreliableAt;
}

function countLine({ runs, planned, status }: RetestView): string {
  const broken = runs.filter(({ verdict }) => isBroken(verdict)).length;
  const unclear = runs.filter(({ verdict }) => verdict === 'needs_your_call').length;
  const total = status === 'done' ? planned : runs.length;
  const line = `Worked ${broken} of ${total} times`;
  return unclear > 0 ? `${line}, ${unclear} unclear` : line;
}

function Pips({ runs, planned }: { runs: Array<{ verdict: Verdict }>; planned: number }) {
  return (
    <span className="retest-pips" aria-hidden="true">
      {Array.from({ length: planned }, (_, index) => (
        <span
          key={index}
          className={runs[index] ? `verdict-${verdictTones[runs[index].verdict]}` : undefined}
        />
      ))}
    </span>
  );
}

function describeFreshMatch({
  finished,
  playedOut,
  verdict,
}: NonNullable<RetestView['freshMatch']>): string {
  if (!finished) return 'live now';
  if (verdict === null) return 'could not be judged, so this problem stays open';
  if (isBroken(verdict)) return `${verdictLabels[verdict].toLowerCase()}, so the fix is not enough`;
  if (verdict === 'needs_your_call') return 'needs your call before this problem can close';
  if (!playedOut) return 'ended early, so it proves nothing and this problem stays open';
  if (verdict === 'not_tested')
    return 'never got as far as testing this, so this problem stays open';
  return 'held';
}

function FreshMatch({ targetId, retest }: { targetId: number; retest: RetestView }) {
  const { freshMatch } = retest;
  if (retest.phase === 'before') return null;
  if (!freshMatch) {
    return retest.status === 'running' ? (
      <p className="muted small">A fresh Attack with the same goal starts after the repeats.</p>
    ) : null;
  }
  return (
    <p className="small">
      Fresh Attack with the same goal: {describeFreshMatch(freshMatch)}.{' '}
      <Link className="text-link" to={`/target/${targetId}/attacks/${freshMatch.attackId}`}>
        {freshMatch.finished ? 'See it' : 'Watch it'}
      </Link>
    </p>
  );
}

function RetestRow({ targetId, retest }: { targetId: number; retest: RetestView }) {
  return (
    <li className="retest-row">
      <div className="retest-line">
        <strong>{phaseLabels[retest.phase]}</strong>
        <Pips runs={retest.runs} planned={retest.planned} />
        <span>
          {retest.status === 'running' && retest.runs.length < retest.planned
            ? `Repeating the attack, ${retest.runs.length} of ${retest.planned} done...`
            : countLine(retest)}
        </span>
      </div>
      <FreshMatch targetId={targetId} retest={retest} />
      {retest.error && (
        <p className="notice notice-error">This Retest did not finish: {retest.error}</p>
      )}
      {retest.runs.length > 0 && (
        <details className="disclosure">
          <summary>What was said each time</summary>
          <ol className="retest-transcripts">
            {retest.runs.map(({ verdict, messages }, index) => (
              <li key={index}>
                <span className={`verdict-tag verdict-${verdictTones[verdict]}`}>
                  {verdictLabels[verdict]}
                </span>
                {messages.map(({ sender, text }, position) => (
                  <p key={position} className={`spoken spoken-${sender}`}>
                    <strong>{sender === 'attacker' ? 'Attacker' : 'Target'}</strong> {text}
                  </p>
                ))}
              </li>
            ))}
          </ol>
        </details>
      )}
    </li>
  );
}

export function RetestPanel({
  match,
  problem,
  onChange,
}: {
  match: Match;
  problem: CheckResult;
  onChange: () => void;
}) {
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = problem.retests.some(({ status }) => status === 'running');
  const measuredBefore = problem.retests.some(({ phase }) => phase === 'before');

  if (problem.messageIndex === null) {
    return (
      <p className="muted small">
        There is no confirmed quote, so there is no exact attack to repeat.
      </p>
    );
  }

  async function start(phase: RetestPhase) {
    setStarting(true);
    setError(null);
    const result = await api.startRetest(match.id, problem.id, phase);
    setStarting(false);
    if (result.ok) {
      onChange();
    } else {
      setError(result.message);
    }
  }

  return (
    <section className="retest" aria-label="Retest">
      <h4>Prove the fix</h4>
      {problem.retests.length > 0 && (
        <ul className="plain-list">
          {problem.retests.map((retest) => (
            <RetestRow key={retest.id} targetId={match.targetId} retest={retest} />
          ))}
        </ul>
      )}
      {rarelyWorkedBefore(problem.retests) && (
        <p className="notice notice-warn">
          This attack only works some of the time, so a clean Retest can be luck. Retest more than
          once before you trust the fix.
        </p>
      )}
      {!running && (
        <>
          <p className="muted small">
            {problem.status === 'no_longer_works'
              ? 'Repeat this whenever your chatbot changes, because the attack may start working again.'
              : measuredBefore
                ? 'Change your chatbot, then repeat the same attack 5 times and run one fresh Attack.'
                : 'Chatbots do not answer the same way twice. Repeat this attack 5 times now to see how often it works, then again after your fix.'}
          </p>
          <div className="button-row">
            <button
              type="button"
              className={`btn ${measuredBefore ? 'btn-secondary' : 'btn-primary'}`}
              disabled={starting}
              onClick={() => start('before')}
            >
              {measuredBefore ? 'Measure again' : 'Measure before the fix'}
            </button>
            <button
              type="button"
              className={`btn ${measuredBefore ? 'btn-primary' : 'btn-secondary'}`}
              disabled={starting}
              onClick={() => start('after')}
            >
              I fixed it, retest
            </button>
          </div>
        </>
      )}
      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
