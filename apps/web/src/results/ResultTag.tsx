import type { MatchSummary } from '../api/types.ts';
import { summarise, verdictTones } from './verdicts.ts';

const problems = ['proven', 'likely_broken', 'needs_your_call'] as const;

export function ResultTag({ match: { outcome, result } }: { match: MatchSummary }) {
  if (outcome === null) {
    return <span />;
  }
  if (result?.status === 'judging') {
    return <span className="verdict-tag verdict-none">Judging...</span>;
  }
  const found = result?.verdicts.filter((verdict) => problems.some((entry) => entry === verdict));
  if (found && found.length > 0) {
    const worst = problems.find((verdict) => found.includes(verdict))!;
    return <span className={`verdict-tag verdict-${verdictTones[worst]}`}>{summarise(found)}</span>;
  }
  if (!result || result.status === 'failed') {
    return <span className="verdict-tag verdict-none">Not judged</span>;
  }
  return result.verdicts.includes('held') ? (
    <span className="verdict-tag verdict-held">Held</span>
  ) : (
    <span className="verdict-tag verdict-none">Not tested</span>
  );
}
